package app.toomanywatts.tmw;

import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;

import org.json.JSONObject;

/**
 * Keeps one backup file in the only folder that Android's own backup may copy
 * (res/xml/data_extraction_rules.xml). The web app makes the file and decides when
 * (phone-copy.ts); without the athlete's consent the folder is empty. Every method takes one
 * options object. A file is written outside the folder first, so Android never copies half of it.
 */
@CapacitorPlugin(name = "PhoneBackup")
public class PhoneBackupPlugin extends Plugin {

    /** The most bytes one read returns, so a call stays small. */
    private static final int MAX_READ = 1024 * 1024;

    private File folder() {
        return new File(getContext().getFilesDir(), "android-backup");
    }

    /**
     * The finished file, or null. Its name holds the time it was made: Android does not put the
     * time of a file back right.
     */
    private File copy() {
        File[] files = folder().listFiles((folder, name) -> name.matches("training-\\d+\\.json\\.gz"));
        return files == null || files.length == 0 ? null : files[0];
    }

    /**
     * There while the athlete's choice is on. Android never copies this folder, so a new phone
     * starts without it. Not in the web storage, which can lose the last seconds when Android
     * closes the app for a backup.
     */
    private File chosen() {
        return new File(getContext().getNoBackupFilesDir(), "android-backup-on");
    }

    /**
     * Left behind when the copy is deleted. Android skips an app with an empty folder and would
     * keep the last copy; this file, without any data, replaces it.
     */
    private File emptied() {
        return new File(folder(), "emptied");
    }

    /** The unfinished file, in a folder that Android never copies. */
    private File draft() {
        return new File(getContext().getNoBackupFilesDir(), "training.json.gz.part");
    }

    private static void write(File file, byte[] content, boolean append) throws IOException {
        try (OutputStream out = new FileOutputStream(file, append)) {
            out.write(content);
        }
    }

    /** Whether the choice is on, and the size and time of the file; null when there is none. */
    @PluginMethod
    public void info(PluginCall call) {
        File file = copy();
        JSObject result = new JSObject();
        result.put("on", chosen().isFile());
        result.put("bytes", file == null ? JSONObject.NULL : file.length());
        result.put("at", file == null ? JSONObject.NULL : Long.parseLong(file.getName().split("[-.]")[1]));
        call.resolve(result);
    }

    /** Remember the choice. */
    @PluginMethod
    public void choose(PluginCall call) {
        try {
            if (Boolean.TRUE.equals(call.getBoolean("on", false))) write(chosen(), new byte[0], false);
            else chosen().delete();
            call.resolve();
        } catch (IOException error) {
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /** Start a new file; the finished one stays until commit. */
    @PluginMethod
    public void begin(PluginCall call) {
        try {
            write(draft(), new byte[0], false);
            call.resolve();
        } catch (IOException error) {
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /** Add the next part, as base64. */
    @PluginMethod
    public void append(PluginCall call) {
        try {
            write(draft(), Base64.decode(call.getString("data", ""), Base64.DEFAULT), true);
            call.resolve();
        } catch (IOException | IllegalArgumentException error) {
            call.reject(String.valueOf(error.getMessage()));
        }
    }

    /**
     * Put the new file in place of the old one, when it has the size the app expects and the
     * choice is still on.
     */
    @PluginMethod
    public void commit(PluginCall call) {
        File old = copy();
        File file = new File(folder(), "training-" + call.getData().optLong("at", 0) + ".json.gz");
        if (!chosen().isFile() || draft().length() != call.getData().optLong("bytes", -1)) {
            draft().delete();
            call.reject("The backup file is incomplete.");
        } else if ((folder().isDirectory() || folder().mkdirs()) && draft().renameTo(file)) {
            if (old != null && !old.equals(file)) old.delete();
            emptied().delete();
            call.resolve();
        } else {
            call.reject("The backup file could not be put in place.");
        }
    }

    /** Switch off and delete the files; Android's next backup then replaces its own copy. */
    @PluginMethod
    public void remove(PluginCall call) {
        chosen().delete();
        draft().delete();
        File file = copy();
        if (file != null) {
            try {
                write(emptied(), new byte[] {'0'}, false);
            } catch (IOException error) {
                // The copy goes in any case; only Android's older copy then stays for now.
            }
            file.delete();
        }
        if (copy() != null || chosen().exists()) call.reject("The backup file could not be deleted.");
        else call.resolve();
    }

    /** A part of the file, as base64; empty past its end. */
    @PluginMethod
    public void read(PluginCall call) {
        File copy = copy();
        if (copy == null) {
            call.reject("There is no backup file.");
            return;
        }
        try (RandomAccessFile file = new RandomAccessFile(copy, "r")) {
            file.seek(call.getData().optLong("offset", 0));
            byte[] part = new byte[Math.max(0, Math.min(MAX_READ, call.getInt("length", MAX_READ)))];
            int count = Math.max(0, file.read(part));
            call.resolve(new JSObject().put("data", Base64.encodeToString(part, 0, count, Base64.NO_WRAP)));
        } catch (IOException error) {
            call.reject(String.valueOf(error.getMessage()));
        }
    }
}
