package com.abedonfill.smsgateway;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import com.journeyapps.barcodescanner.ScanContract;
import com.journeyapps.barcodescanner.ScanOptions;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Companion app for AbedonFill's local SMS gateway.
 *
 * Permissions are requested only after the explanation on screen, pairing is
 * an explicit user action, and sync must be started manually.
 */
public class MainActivity extends AppCompatActivity {
    static final String PREFS = "abedonfill_sms_prefs";
    static final String KEY_SERVER_URL = "server_url";
    static final String KEY_ALLOWED_SENDER = "allowed_sender";
    static final String KEY_SYNC_ENABLED = "sync_enabled";
    static final String KEY_DEVICE_TOKEN = "device_token";

    private TextView permissionStatus;
    private TextView pairingStatus;
    private TextView syncStatus;
    private EditText serverInput;
    private EditText pairingTokenInput;
    private EditText senderInput;
    private Button permissionButton;
    private Button scanButton;
    private Button pairButton;
    private Button startSyncButton;
    private Button stopSyncButton;
    private Button unpairButton;

    private final ActivityResultLauncher<String[]> permissionLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), result -> {
                updateStatus();
            });

    private final ActivityResultLauncher<ScanOptions> scanLauncher =
            registerForActivityResult(new ScanContract(), result -> {
                if (result.getContents() != null) handlePairingPayload(result.getContents());
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        permissionStatus = findViewById(R.id.permission_status);
        pairingStatus = findViewById(R.id.pairing_status);
        syncStatus = findViewById(R.id.sync_status);
        serverInput = findViewById(R.id.server_url);
        pairingTokenInput = findViewById(R.id.pairing_token);
        senderInput = findViewById(R.id.allowed_sender);
        permissionButton = findViewById(R.id.btn_permissions);
        scanButton = findViewById(R.id.btn_scan);
        pairButton = findViewById(R.id.btn_pair);
        startSyncButton = findViewById(R.id.btn_start_sync);
        stopSyncButton = findViewById(R.id.btn_stop_sync);
        unpairButton = findViewById(R.id.btn_unpair);

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        serverInput.setText(prefs.getString(KEY_SERVER_URL, ""));
        senderInput.setText(prefs.getString(KEY_ALLOWED_SENDER, "16222"));

        permissionButton.setOnClickListener(v -> requestSmsPermissions());
        scanButton.setOnClickListener(v -> {
            ScanOptions options = new ScanOptions();
            options.setDesiredBarcodeFormats(ScanOptions.QR_CODE);
            options.setPrompt(getString(R.string.scan_prompt));
            options.setBeepEnabled(false);
            options.setOrientationLocked(false);
            scanLauncher.launch(options);
        });
        pairButton.setOnClickListener(v -> pair());
        startSyncButton.setOnClickListener(v -> startSync());
        stopSyncButton.setOnClickListener(v -> stopSync());
        unpairButton.setOnClickListener(v -> unpair());

        updateStatus();
    }

    private String[] requiredPermissions() {
        List<String> permissions = new ArrayList<>();
        permissions.add(Manifest.permission.SEND_SMS);
        permissions.add(Manifest.permission.RECEIVE_SMS);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        return permissions.toArray(new String[0]);
    }

    private boolean hasSmsPermissions() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestSmsPermissions() {
        permissionLauncher.launch(requiredPermissions());
    }

    private void updateStatus() {
        permissionStatus.setText(hasSmsPermissions() ? R.string.permission_granted : R.string.permission_missing);
        permissionButton.setEnabled(!hasSmsPermissions());

        boolean paired = !SecureStore.get(this, KEY_DEVICE_TOKEN).isEmpty();
        pairingStatus.setText(paired ? R.string.pairing_paired : R.string.pairing_not_paired);
        pairButton.setEnabled(!paired);
        unpairButton.setEnabled(paired);

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean syncing = prefs.getBoolean(KEY_SYNC_ENABLED, false);
        syncStatus.setText(syncing ? R.string.sync_running : R.string.sync_stopped);
        startSyncButton.setEnabled(paired && hasSmsPermissions() && !syncing);
        stopSyncButton.setEnabled(syncing);
    }

    private void handlePairingPayload(String payload) {
        try {
            Uri uri = Uri.parse(payload);
            if (!"abedonfill-sms".equals(uri.getScheme()) || !"pair".equals(uri.getHost())) {
                pairingStatus.setText(R.string.pairing_invalid_qr);
                return;
            }
            String url = uri.getQueryParameter("url");
            String token = uri.getQueryParameter("token");
            if (url == null || token == null) {
                pairingStatus.setText(R.string.pairing_invalid_qr);
                return;
            }
            serverInput.setText(url);
            pairingTokenInput.setText(token);
            pairingStatus.setText(R.string.pairing_scanned);
        } catch (Exception e) {
            pairingStatus.setText(R.string.pairing_invalid_qr);
        }
    }

    private void pair() {
        final String url;
        try {
            url = GatewayApi.normalizeBaseUrl(serverInput.getText().toString());
        } catch (Exception e) {
            pairingStatus.setText(R.string.pairing_url_invalid);
            return;
        }
        final String token = pairingTokenInput.getText().toString().trim();
        if (token.isEmpty()) {
            pairingStatus.setText(R.string.pairing_token_missing);
            return;
        }
        pairingStatus.setText(R.string.pairing_in_progress);
        pairButton.setEnabled(false);
        final String deviceName = (Build.MANUFACTURER + " " + Build.MODEL).trim();

        new Thread(() -> {
            try {
                JSONObject response = GatewayApi.pair(url, token, deviceName);
                String deviceToken = response.getString("deviceToken");
                SecureStore.put(this, KEY_DEVICE_TOKEN, deviceToken);
                getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                        .putString(KEY_SERVER_URL, url)
                        .apply();
                runOnUiThread(() -> {
                    pairingTokenInput.setText("");
                    pairingStatus.setText(R.string.pairing_success);
                    updateStatus();
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    pairingStatus.setText(getString(R.string.pairing_failed, e.getMessage()));
                    updateStatus();
                });
            }
        }).start();
    }

    private void unpair() {
        stopSync();
        SecureStore.remove(this, KEY_DEVICE_TOKEN);
        pairingStatus.setText(R.string.pairing_removed);
        updateStatus();
    }

    private void startSync() {
        if (!hasSmsPermissions()) {
            permissionStatus.setText(R.string.permission_needed_first);
            return;
        }
        String sender = senderInput.getText().toString().trim();
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putBoolean(KEY_SYNC_ENABLED, true)
                .putString(KEY_ALLOWED_SENDER, sender.isEmpty() ? "16222" : sender)
                .apply();
        Intent intent = new Intent(this, SmsSyncService.class).setAction(SmsSyncService.ACTION_START);
        ContextCompat.startForegroundService(this, intent);
        updateStatus();
    }

    private void stopSync() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(KEY_SYNC_ENABLED, false).apply();
        stopService(new Intent(this, SmsSyncService.class));
        updateStatus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateStatus();
    }
}
