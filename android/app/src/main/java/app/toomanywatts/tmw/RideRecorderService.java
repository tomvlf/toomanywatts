package app.toomanywatts.tmw;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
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
 * Foreground service that owns GPS while a ride records, screen off included. Fixes go to
 * the listener while the web view is visible and into a bounded buffer that drain() serves
 * after a device timestamp, so a paused web view loses nothing. All methods must be called
 * on the main thread (the plugin posts there): requestLocationUpdates needs a looper.
 */
public class RideRecorderService extends Service implements LocationListener {

    private static final String CHANNEL_ID = "tmw-ride-recorder";
    private static final int NOTIFICATION_ID = 1;
    private static final int MAX_BUFFER = 10000;

    /** The running instance, for the plugin in the same process. */
    public static RideRecorderService instance;

    private LocationManager locationManager;
    private PowerManager.WakeLock wakeLock;
    private final ArrayDeque<RecordedFix> buffer = new ArrayDeque<>();
    private Long recordingSince;

    /** Live delivery while the web view is visible; the plugin sets this. */
    public interface FixListener {
        void onFix(RecordedFix fix);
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

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // The plugin starts the service and then calls the methods below on the main thread.
        return START_NOT_STICKY;
    }

    public boolean isRecording() {
        return recordingSince != null;
    }

    public Long recordingSince() {
        return recordingSince;
    }

    public void startRecording(boolean highAccuracy) {
        if (isRecording()) return;
        recordingSince = System.currentTimeMillis();
        synchronized (buffer) {
            buffer.clear();
        }
        wakeLock.acquire();
        String provider = highAccuracy ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        // About 1 Hz; high accuracy only when the rider navigates or records outside.
        locationManager.requestLocationUpdates(provider, 1000L, 0f, this);
        startForeground(NOTIFICATION_ID, notification());
    }

    public void stopRecording() {
        if (!isRecording()) return;
        locationManager.removeUpdates(this);
        if (wakeLock.isHeld()) wakeLock.release();
        recordingSince = null;
        stopForeground(true);
        stopSelf();
    }

    /** Fixes recorded after afterTimestamp, oldest first. */
    public List<RecordedFix> drain(long afterTimestamp) {
        List<RecordedFix> result = new ArrayList<>();
        synchronized (buffer) {
            for (RecordedFix fix : buffer) {
                if (fix.at > afterTimestamp) result.add(fix);
            }
            while (buffer.size() > MAX_BUFFER) buffer.removeFirst();
        }
        return result;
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
        synchronized (buffer) {
            buffer.addLast(fix);
            while (buffer.size() > MAX_BUFFER) buffer.removeFirst();
        }
        if (listener != null) listener.onFix(fix);
    }

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}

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
                new NotificationChannel(CHANNEL_ID, "Ride recording", NotificationManager.IMPORTANCE_LOW));
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Too Many Watts")
                .setContentText("Recording your ride")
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
