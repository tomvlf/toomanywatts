package app.toomanywatts.tmw;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.OutputStream;

/**
 * Saves a file where the athlete chooses, with Android's own screen for that. A download link does
 * nothing in an app shell, so without this an export would seem to work and save nothing. The app
 * hands over the file in parts (save-file.ts); needs no storage permission.
 */
@CapacitorPlugin(name = "FileSaver")
public class FileSaverPlugin extends Plugin {

    /** The file that is being written, and its open stream. */
    private Uri target;
    private OutputStream out;

    /** Ask where to save; answers whether the athlete chose a place. */
    @PluginMethod
    public void choose(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(call.getString("type", "application/octet-stream"))
                .putExtra(Intent.EXTRA_TITLE, call.getString("name", "export"));
        try {
            startActivityForResult(call, intent, "chosen");
        } catch (RuntimeException error) {
            call.reject("This phone has no screen to choose a folder.");
        }
    }

    @ActivityCallback
    private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null
                ? result.getData().getData() : null;
        try {
            drop();
            if (uri != null) {
                target = uri;
                out = getContext().getContentResolver().openOutputStream(uri, "wt");
                if (out == null) throw new IOException("The file could not be opened.");
            }
            call.resolve(new JSObject().put("chosen", uri != null));
        } catch (IOException | RuntimeException error) {
            drop();
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /** Add the next part, as base64. */
    @PluginMethod
    public void append(PluginCall call) {
        try {
            if (out == null) throw new IOException("There is no open file.");
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            drop();
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /** Close the finished file. */
    @PluginMethod
    public void finish(PluginCall call) {
        try {
            if (out == null) throw new IOException("There is no open file.");
            out.close();
            out = null;
            target = null;
            call.resolve();
        } catch (IOException error) {
            drop();
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /** Take a file back that could not be made whole. */
    @PluginMethod
    public void cancel(PluginCall call) {
        drop();
        call.resolve();
    }

    /** Half a file looks like a good one, so it goes. */
    private void drop() {
        try {
            if (out != null) out.close();
        } catch (IOException ignored) {
            // The file goes away below.
        }
        try {
            if (target != null) DocumentsContract.deleteDocument(getContext().getContentResolver(), target);
        } catch (IOException | RuntimeException ignored) {
            // Some places do not allow deleting; the app still says that saving failed.
        }
        out = null;
        target = null;
    }
}
