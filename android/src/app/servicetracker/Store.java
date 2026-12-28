package app.servicetracker;

import android.content.Context;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Every shift, as one JSON object of id to shift, in the app's private storage. */
final class Store {
    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getFilesDir(), "shifts.json"));
    }

    /** Null only when nothing was ever saved. A file that exists but can't be read throws. */
    static synchronized String load(Context c) throws IOException {
        AtomicFile f = file(c);
        try {
            return new String(f.readFully(), StandardCharsets.UTF_8);
        } catch (java.io.FileNotFoundException e) {
            if (f.getBaseFile().exists()) throw e;
            return null;
        }
    }

    static synchronized boolean save(Context c, String json) {
        AtomicFile f = file(c);
        FileOutputStream out = null;
        try {
            out = f.startWrite();
            out.write(json.getBytes(StandardCharsets.UTF_8));
            f.finishWrite(out);
            return true;
        } catch (IOException e) {
            if (out != null) f.failWrite(out);
            return false;
        }
    }
}
