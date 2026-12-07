package id.ac.petra.gtlvr.plugins;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

// Md5Plugin(): hash MD5 file hasil unduhan secara streaming (buffer 8 KB),
// sehingga video besar tidak perlu dimuat seluruhnya ke memori WebView.
@CapacitorPlugin(name = "Md5")
public class Md5Plugin extends Plugin {
    private static final char[] HEX = "0123456789abcdef".toCharArray();

    @PluginMethod
    public void hash(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("path wajib diisi");
            return;
        }

        // Directory.Data di Android = context.getFilesDir() (lihat Filesystem.java).
        File base = getContext().getFilesDir();
        File file = new File(base, path);
        try {
            if (!file.getCanonicalPath().startsWith(base.getCanonicalPath() + File.separator)) {
                call.reject("Path tidak diizinkan");
                return;
            }
        } catch (IOException e) {
            call.reject("Path tidak valid: " + e.getMessage());
            return;
        }
        if (!file.isFile()) {
            call.reject("File tidak ditemukan: " + path);
            return;
        }

        byte[] buffer = new byte[8192];
        try (FileInputStream in = new FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("MD5");
            int read;
            while ((read = in.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
            byte[] bytes = digest.digest();
            StringBuilder hex = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) {
                int v = b & 0xff;
                hex.append(HEX[v >>> 4]).append(HEX[v & 0x0f]);
            }
            JSObject result = new JSObject();
            result.put("value", hex.toString());
            call.resolve(result);
        } catch (IOException | NoSuchAlgorithmException e) {
            call.reject("Gagal menghitung MD5: " + e.getMessage());
        }
    }
}
