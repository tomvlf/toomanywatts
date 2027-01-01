package app.toomanywatts.tmw;

import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Before super: the app's page reads the list of native parts as soon as it loads.
        registerPlugin(BleTransportPlugin.class);
        registerPlugin(RideRecorderPlugin.class);
        registerPlugin(FileSaverPlugin.class);
        // Android 8 cannot promise an encrypted backup, so the choice is not offered there.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) registerPlugin(PhoneBackupPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
