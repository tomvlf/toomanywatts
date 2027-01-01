package app.toomanywatts.tmw;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

/**
 * Bridge between the web app's RideRecorder contract (recorder-plugin.ts) and the
 * foreground service. All service calls happen on the main thread: the location listener
 * needs a looper. A "fix" event only says that there are new positions; the app fetches them
 * with drain(), in order and without a gap, also after the screen was off.
 */
@CapacitorPlugin(
        name = "RideRecorder",
        permissions = {
                // Android 12 and later ignore a request for the exact position alone.
                @Permission(alias = "location", strings = {
                        Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
                @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
        })
public class RideRecorderPlugin extends Plugin {

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasRoughLocation() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    /** Run on the main thread, where the service and its location listener live. */
    private void onMain(Runnable runnable) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            runnable.run();
        } else {
            new Handler(Looper.getMainLooper()).post(runnable);
        }
    }

    /** Ask for the position, and from Android 13 whether the notification may show. */
    private void askPermission(PluginCall call, String callback) {
        requestPermissionForAliases(Build.VERSION.SDK_INT >= 33
                ? new String[]{"location", "notifications"} : new String[]{"location"}, call, callback);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (hasLocationPermission()) startAllowed(call);
        else askPermission(call, "startAllowed");
    }

    /** Recording needs the exact position; a hidden notification does not stop it. */
    @PermissionCallback
    private void startAllowed(PluginCall call) {
        if (!hasLocationPermission()) {
            call.resolve(failure("refused", "Recording needs permission for your exact location."));
            return;
        }
        boolean highAccuracy = call.getBoolean("highAccuracy", false);
        onMain(() -> RideRecorderService.start(getContext(), highAccuracy, problem -> {
            RideRecorderService service = RideRecorderService.instance;
            if (problem != null || service == null) {
                call.resolve(failure("unavailable",
                        problem != null ? String.valueOf(problem.getMessage()) : "The recorder did not start."));
                return;
            }
            service.listener = new RideRecorderService.FixListener() {
                @Override
                public void onFix() {
                    notifyListeners("fix", new JSObject());
                }

                @Override
                public void onLocationOff() {
                    notifyListeners("locationOff", new JSObject());
                }
            };
            call.resolve(success());
        }));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        onMain(() -> {
            RideRecorderService service = RideRecorderService.instance;
            if (service != null) service.stopRecording();
            call.resolve(success());
        });
    }

    @PluginMethod
    public void drain(PluginCall call) {
        // getLong misses numbers that arrive as a small integer.
        long afterTimestamp = call.getData().optLong("afterTimestamp", 0L);
        onMain(() -> {
            RideRecorderService service = RideRecorderService.instance;
            JSArray fixes = new JSArray();
            if (service != null) {
                for (RideRecorderService.RecordedFix fix : service.drain(afterTimestamp)) {
                    fixes.put(fixToJS(fix));
                }
            }
            JSObject result = new JSObject();
            result.put("fixes", fixes);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void status(PluginCall call) {
        onMain(() -> {
            RideRecorderService service = RideRecorderService.instance;
            JSObject result = new JSObject();
            result.put("recording", service != null && service.isRecording());
            Long since = service == null ? null : service.recordingSince();
            result.put("since", since != null ? since : JSONObject.NULL);
            call.resolve(result);
        });
    }

    /** Ask, and answer only once the rider has answered. */
    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasLocationPermission()) answerPermission(call);
        else askPermission(call, "answerPermission");
    }

    @PermissionCallback
    private void answerPermission(PluginCall call) {
        call.resolve(new JSObject().put("granted", hasLocationPermission()));
    }

    @PluginMethod
    public void locate(PluginCall call) {
        if (hasRoughLocation()) locateAllowed(call);
        else requestPermissionForAlias("location", call, "locateAllowed");
    }

    /** A rough position is enough to show where you are. */
    @PermissionCallback
    private void locateAllowed(PluginCall call) {
        if (!hasRoughLocation()) {
            call.resolve(failure("refused", "Location permission required"));
            return;
        }
        onMain(() -> {
            LocationManager manager =
                    (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
            Handler handler = new Handler(Looper.getMainLooper());
            boolean[] done = {false};
            LocationListener listener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    if (done[0]) return;
                    done[0] = true;
                    manager.removeUpdates(this);
                    JSObject value = new JSObject();
                    value.put("lat", location.getLatitude());
                    value.put("lng", location.getLongitude());
                    call.resolve(success(value));
                }

                @Override
                public void onProviderEnabled(String provider) {}

                @Override
                public void onProviderDisabled(String provider) {}
            };
            Runnable timeout = () -> {
                if (done[0]) return;
                done[0] = true;
                manager.removeUpdates(listener);
                call.resolve(failure("timeout", "Location timed out"));
            };
            try {
                manager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 0L, 0f, listener);
                handler.postDelayed(timeout, 10_000);
            } catch (SecurityException | IllegalArgumentException error) {
                call.resolve(failure("unavailable", String.valueOf(error.getMessage())));
            }
        });
    }

    @PluginMethod
    public void setScreenOn(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
        call.resolve(success());
    }

    private JSObject success() {
        JSObject result = new JSObject();
        result.put("ok", true);
        return result;
    }

    private JSObject success(JSObject value) {
        JSObject result = success();
        result.put("value", value);
        return result;
    }

    private JSObject failure(String reason, String message) {
        JSObject error = new JSObject();
        error.put("reason", reason);
        error.put("message", message);
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("error", error);
        return result;
    }

    private JSObject fixToJS(RideRecorderService.RecordedFix fix) {
        JSObject obj = new JSObject();
        obj.put("at", fix.at);
        obj.put("lat", fix.lat);
        obj.put("lng", fix.lng);
        obj.put("accuracy", fix.accuracy != null ? fix.accuracy : JSONObject.NULL);
        obj.put("elevation", fix.elevation != null ? fix.elevation : JSONObject.NULL);
        obj.put("speedMps", fix.speedMps != null ? fix.speedMps : JSONObject.NULL);
        return obj;
    }
}
