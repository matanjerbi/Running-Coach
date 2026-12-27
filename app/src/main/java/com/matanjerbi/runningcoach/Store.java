package com.matanjerbi.runningcoach;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

class Store {
    static synchronized void write(File f, String s) {
        try {
            File t = new File(f.getPath() + ".tmp");
            Files.write(t.toPath(), s.getBytes(StandardCharsets.UTF_8));
            Files.move(t.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException ignored) {}
    }
    static synchronized String read(File f) {
        try { return f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : ""; } catch (IOException e) { return ""; }
    }
}
