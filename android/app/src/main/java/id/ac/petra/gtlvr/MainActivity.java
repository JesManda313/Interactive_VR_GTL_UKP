package id.ac.petra.gtlvr;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import id.ac.petra.gtlvr.plugins.Md5Plugin;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Harus sebelum super.onCreate(): di sana bridge dibentuk dari bridgeBuilder.
        registerPlugin(Md5Plugin.class);
        super.onCreate(savedInstanceState);
    }
}
