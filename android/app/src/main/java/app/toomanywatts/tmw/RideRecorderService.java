package app.toomanywatts.tmw;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

/**
 * Foreground service that owns GPS while a ride records, screen off included. Every fix waits
 * in a buffer until the web view has fetched it with drain(), so a paused web view loses
 * nothing; the listener only says that there is something new. All methods must be called on the
 * main thread (the plugin posts there): requestLocationUpdates needs a looper.
 */
public class RideRecorderService extends Service implements LocationListener {

    private static final String CHANNEL_ID = "tmw-ride-recorder";
    private static final int NOTIFICATION_ID = 1;
    /** More than a day at one fix a second; fetched fixes leave, so only a dead web view fills it. */
    private static final int MAX_BUFFER = 100_000;

    /** Hears whether recording started: null, or what went wrong. */
    public interface StartListener {
        void onStarted(Exception problem);
    }

    /** The start that waits for the service to be ready. */
    private static StartListener waiting;
    private static boolean waitingHighAccuracy;

    /** The running instance, for the plugin in the same process. */
    public static RideRecorderService instance;

    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private final ArrayDeque<RecordedFix> buffer = new ArrayDeque<>();
    private Long recordingSince;

    /** Hears that something happened; the plugin sets this. */
    public interface FixListener {
        void onFix();

        void onLocationOff();
    }

    public FixListener listener;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TooManyWatts:RideRecorder");
    }

    /** Start the service and, once it is ready, the recording; the listener hears how it went. */
    public static void start(Context context, boolean highAccuracy, StartListener listener) {
        if (instance != null && instance.isRecording()) {
            listener.onStarted(null);
            return;
        }
        if (waiting != null) {
            listener.onStarted(new IllegalStateException("The recording is already starting."));
            return;
        }
        waiting = listener;
        waitingHighAccuracy = highAccuracy;
        try {
            context.startForegroundService(new Intent(context, RideRecorderService.class));
        } catch (RuntimeException problem) {
            waiting = null;
            listener.onStarted(problem);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        StartListener listener = waiting;
        waiting = null;
        Exception problem = null;
        try {
            // Android ends an app whose service does not show its notification at once.
            startForeground(NOTIFICATION_ID, notification());
            if (listener != null) startRecording(waitingHighAccuracy);
        } catch (RuntimeException refused) {
            problem = refused;
        }
        if (!isRecording()) {
            stopForeground(true);
            stopSelf();
        }
        if (listener != null) listener.onStarted(problem);
        return START_NOT_STICKY;
    }

    public boolean isRecording() {
        return recordingSince != null;
    }

    public Long recordingSince() {
        return recordingSince;
    }

    /** Ask for positions first: only when Android agrees does anything say "recording". */
    private void startRecording(boolean highAccuracy) {
        if (isRecording()) return;
        buffer.clear();
        String provider = highAccuracy ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        if (!locationManager.isProviderEnabled(provider)) {
            throw new IllegalStateException("Location is turned off. Turn it on and try again.");
        }
        // About 1 Hz; high accuracy only when the rider navigates or records outside.
        locationManager.requestLocationUpdates(provider, 1000L, 0f, this);
        wakeLock.acquire();
        recordingSince = System.currentTimeMillis();
    }

    public void stopRecording() {
        if (!isRecording()) return;
        locationManager.removeUpdates(this);
        if (wakeLock.isHeld()) wakeLock.release();
        recordingSince = null;
        listener = null;
        stopForeground(true);
        stopSelf();
    }

    /** Fixes recorded after afterTimestamp, oldest first; the web view has the earlier ones. */
    public List<RecordedFix> drain(long afterTimestamp) {
        while (!buffer.isEmpty() && buffer.peekFirst().at <= afterTimestamp) buffer.removeFirst();
        return new ArrayList<>(buffer);
    }

    @Override
    public void onLocationChanged(Location location) {
        RecordedFix fix = new RecordedFix(
                location.getTime(),
                location.getLatitude(),
                location.getLongitude(),
                location.hasAccuracy() ? Double.valueOf(location.getAccuracy()) : null,
                location.hasAltitude() ? Double.valueOf(location.getAltitude()) : null,
                location.hasSpeed() ? Double.valueOf(location.getSpeed()) : null
        );
        buffer.addLast(fix);
        while (buffer.size() > MAX_BUFFER) buffer.removeFirst();
        if (listener != null) listener.onFix();
    }

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {
        if (listener != null) listener.onLocationOff();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        if (isRecording()) stopRecording();
        if (instance == this) instance = null;
        super.onDestroy();
    }

    private Notification notification() {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        manager.createNotificationChannel(
                new NotificationChannel(CHANNEL_ID, getString(R.string.recording_channel),
                        NotificationManager.IMPORTANCE_LOW));
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(getString(R.string.app_name))
                .setContentText(getString(R.string.recording_ride))
                .setContentIntent(PendingIntent.getActivity(this, 0,
                        new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    /** One recorded fix on the device clock; mirrors RecorderFix in recorder-plugin.ts. */
    public static class RecordedFix {
        public final long at;
        public final double lat;
        public final double lng;
        public final Double accuracy;
        public final Double elevation;
        public final Double speedMps;

        RecordedFix(long at, double lat, double lng, Double accuracy, Double elevation, Double speedMps) {
            this.at = at;
            this.lat = lat;
            this.lng = lng;
            this.accuracy = accuracy;
            this.elevation = elevation;
            this.speedMps = speedMps;
        }
    }
}
