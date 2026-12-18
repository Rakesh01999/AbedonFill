package com.abedonfill.smsgateway;

import android.content.Context;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Base64;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

/**
 * Stores the gateway device token encrypted with a non-exportable Android
 * Keystore key. Nothing sensitive is written in plaintext.
 */
public final class SecureStore {
    private static final String PREFS = "abedonfill_sms_secure";
    private static final String KEY_ALIAS = "abedonfill_sms_device_key";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";

    private SecureStore() {}

    private static SecretKey key() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (!keyStore.containsAlias(KEY_ALIAS)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(
                    KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            generator.generateKey();
        }
        return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
    }

    public static void put(Context context, String name, String value) {
        if (value == null) {
            remove(context, name);
            return;
        }
        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            String stored = Base64.getEncoder().encodeToString(cipher.getIV())
                    + ":" + Base64.getEncoder().encodeToString(encrypted);
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(name, stored).apply();
        } catch (Exception ignored) {
            // Never fall back to plaintext storage.
        }
    }

    public static String get(Context context, String name) {
        String stored = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(name, null);
        if (stored == null) return "";
        try {
            String[] parts = stored.split(":", 2);
            if (parts.length != 2) return "";
            byte[] iv = Base64.getDecoder().decode(parts[0]);
            byte[] encrypted = Base64.getDecoder().decode(parts[1]);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return "";
        }
    }

    public static void remove(Context context, String name) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(name).apply();
    }
}
