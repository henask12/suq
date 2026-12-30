package app.suq.stall;

import android.Manifest;
import android.content.ContentUris;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@CapacitorPlugin(
    name = "BackupFinder",
    permissions = { @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }) }
)
public class BackupFinderPlugin extends Plugin {

    @PluginMethod
    public void findLatest(PluginCall call) {
        if (needsStoragePermission() && !hasStoragePermission()) {
            requestPermissionForAlias("storage", call, "storagePermsCallback");
            return;
        }
        resolveFind(call);
    }

    @PermissionCallback
    private void storagePermsCallback(PluginCall call) {
        resolveFind(call);
    }

    private void resolveFind(PluginCall call) {
        getBridge()
            .execute(() -> {
                try {
                    File found = findBestBackup();
                    JSObject ret = new JSObject();
                    if (found == null) {
                        ret.put("found", false);
                        call.resolve(ret);
                        return;
                    }
                    File cached = copyToCache(found);
                    ret.put("found", true);
                    ret.put("name", found.getName());
                    ret.put("uri", Uri.fromFile(cached).toString());
                    call.resolve(ret);
                } catch (Exception e) {
                    call.reject("Could not look for a Suq backup.", e);
                }
            });
    }

    private boolean needsStoragePermission() {
        return Build.VERSION.SDK_INT <= 32;
    }

    private boolean hasStoragePermission() {
        return (
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_EXTERNAL_STORAGE) ==
            PackageManager.PERMISSION_GRANTED
        );
    }

    private File findBestBackup() {
        File best = findFromFolders();
        File media = findFromMediaStore();
        if (media != null && (best == null || media.lastModified() >= best.lastModified())) return media;
        return best;
    }

    private File findFromFolders() {
        List<File> matches = new ArrayList<>();
        for (File dir : candidateDirs()) collectBackups(dir, 2, matches);
        File best = null;
        for (File file : matches) {
            if (best == null || file.lastModified() > best.lastModified()) best = file;
        }
        return best;
    }

    private void collectBackups(File dir, int depth, List<File> out) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File file : files) {
            if (file.isFile() && isSuqBackup(file.getName()) && file.canRead()) out.add(file);
            else if (file.isDirectory() && depth > 0) collectBackups(file, depth - 1, out);
        }
    }

    private File findFromMediaStore() {
        Uri collection = MediaStore.Files.getContentUri("external");
        String[] projection = {
            MediaStore.Files.FileColumns._ID,
            MediaStore.Files.FileColumns.DISPLAY_NAME,
            MediaStore.Files.FileColumns.DATE_MODIFIED,
        };
        String selection = MediaStore.Files.FileColumns.DISPLAY_NAME + " LIKE ?";
        String[] args = { "suq-backup-%.json" };
        File newest = null;
        long newestTime = 0;
        try (
            Cursor cursor = getContext()
                .getContentResolver()
                .query(collection, projection, selection, args, MediaStore.Files.FileColumns.DATE_MODIFIED + " DESC")
        ) {
            if (cursor == null) return null;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DISPLAY_NAME);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DATE_MODIFIED);
            while (cursor.moveToNext()) {
                String name = cursor.getString(nameCol);
                if (!isSuqBackup(name)) continue;
                long modified = cursor.getLong(dateCol) * 1000L;
                if (newest != null && modified < newestTime) continue;
                Uri uri = ContentUris.withAppendedId(collection, cursor.getLong(idCol));
                File copied = copyUriToTemp(uri, name);
                if (copied == null) continue;
                copied.setLastModified(modified > 0 ? modified : copied.lastModified());
                newest = copied;
                newestTime = modified;
            }
        } catch (Exception ignored) {
            return newest;
        }
        return newest;
    }

    private List<File> candidateDirs() {
        List<File> dirs = new ArrayList<>();
        File ext = Environment.getExternalStorageDirectory();
        dirs.add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS));
        dirs.add(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS));
        dirs.add(new File(ext, "Download"));
        dirs.add(new File(ext, "Downloads"));
        dirs.add(new File(ext, "Documents"));
        dirs.add(new File(ext, "Telegram"));
        dirs.add(new File(ext, "Telegram/Telegram Documents"));
        dirs.add(new File(ext, "Telegram/Telegram Files"));
        dirs.add(new File(ext, "Android/media/org.telegram.messenger/Telegram/Telegram Documents"));
        dirs.add(new File(ext, "Android/media/org.telegram.messenger/Telegram/Telegram Files"));
        return dirs;
    }

    private boolean isSuqBackup(String name) {
        if (name == null) return false;
        String lower = name.toLowerCase(Locale.US);
        return lower.startsWith("suq-backup-") && lower.endsWith(".json");
    }

    private File copyToCache(File source) throws Exception {
        File cached = new File(getContext().getCacheDir(), "suq-import-backup.json");
        if (source.getCanonicalPath().equals(cached.getCanonicalPath())) return cached;
        try (InputStream in = new FileInputStream(source); OutputStream out = new FileOutputStream(cached)) {
            copy(in, out);
        }
        return cached;
    }

    private File copyUriToTemp(Uri uri, String name) {
        File temp = new File(getContext().getCacheDir(), "suq-media-" + name);
        try (
            InputStream in = getContext().getContentResolver().openInputStream(uri);
            OutputStream out = new FileOutputStream(temp)
        ) {
            if (in == null) return null;
            copy(in, out);
            return temp;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void copy(InputStream in, OutputStream out) throws Exception {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }
}
