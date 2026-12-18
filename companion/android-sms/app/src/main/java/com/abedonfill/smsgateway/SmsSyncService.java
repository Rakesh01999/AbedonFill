package com.abedonfill.smsgateway;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.IBinder;
import android.telephony.SmsManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Foreground service that polls the local gateway for queued SMS jobs and
 * sends them with the phone's own SIM. It only runs after the user presses
 * "Start SMS sync"; stopping it (or unpairing) ends all polling.
 *
 * Outgoing message bodies are not kept: they are sent and the job is
 * reported back to the gateway immediately.
 */
public class SmsSyncService extends Service {
    public static final String ACTION_START = "com.abedonfill.smsgateway.START_SYNC";
    private static final String CHANNEL_ID = "abedonfill_sms_sync";
    private static final int NOTIFICATION_ID = 4102;
    private static final long POLL_SECONDS = 10;

    private ScheduledExecutorService scheduler;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(NOTIFICATION_ID, buildNotification());
        if (scheduler == null || scheduler.isShutdown()) {
            scheduler = Executors.newSingleThreadScheduledExecutor();
            scheduler.scheduleWithFixedDelay(this::pollOnce, 0, POLL_SECONDS, TimeUnit.SECONDS);
        }
        return START_STICKY;
    }

    private Notification buildNotification() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    getString(R.string.notification_channel),
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription(getString(R.string.notification_channel_desc));
            manager.createNotificationChannel(channel);
        }
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_notify_sync)
                .setContentTitle(getString(R.string.notification_title))
                .setContentText(getString(R.string.notification_text))
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }

    private void pollOnce() {
        SharedPreferences prefs = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        if (!prefs.getBoolean(MainActivity.KEY_SYNC_ENABLED, false)) {
            stopSelf();
            return;
        }
        String serverUrl = prefs.getString(MainActivity.KEY_SERVER_URL, "");
        String deviceToken = SecureStore.get(this, MainActivity.KEY_DEVICE_TOKEN);
        if (serverUrl.isEmpty() || deviceToken.isEmpty()) return;

        try {
            JSONArray jobs = GatewayApi.jobs(serverUrl, deviceToken);
            if (jobs == null) return;
            for (int i = 0; i < jobs.length(); i++) {
                JSONObject job = jobs.getJSONObject(i);
                String id = job.getString("id");
                String recipient = job.getString("recipient");
                String body = job.getString("body");
                boolean sent = false;
                try {
                    SmsManager sms = SmsManager.getDefault();
                    ArrayList<String> parts = sms.divideMessage(body);
                    if (parts.size() > 1) {
                        sms.sendMultipartTextMessage(recipient, null, parts, null, null);
                    } else {
                        sms.sendTextMessage(recipient, null, body, null, null);
                    }
                    sent = true;
                } catch (Exception ignored) {
                    sent = false;
                }
                GatewayApi.report(serverUrl, deviceToken, id, sent);
            }
            GatewayApi.heartbeat(serverUrl, deviceToken);
        } catch (Exception ignored) {
            // Gateway unreachable: retry on the next poll, never persist the body.
        }
    }

    @Override
    public void onDestroy() {
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
