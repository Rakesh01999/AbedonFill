package com.abedonfill.smsgateway;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Forwards incoming SMS replies to the local gateway.
 *
 * Android delivers every incoming SMS to this receiver while RECEIVE_SMS is
 * granted. The receiver immediately filters by the user-configured sender and
 * ignores everything else: no message from any other sender is stored,
 * logged or forwarded. The SMS body is only held in memory while it is being
 * posted to the gateway.
 */
public class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;

        SharedPreferences prefs = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(MainActivity.KEY_SYNC_ENABLED, false)) return;

        String serverUrl = prefs.getString(MainActivity.KEY_SERVER_URL, "");
        String deviceToken = SecureStore.get(context, MainActivity.KEY_DEVICE_TOKEN);
        if (serverUrl.isEmpty() || deviceToken.isEmpty()) return;

        SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (messages == null || messages.length == 0) return;

        String sender = messages[0].getDisplayOriginatingAddress();
        if (sender == null) return;
        String allowed = prefs.getString(MainActivity.KEY_ALLOWED_SENDER, "16222");
        if (!senderMatches(sender, allowed)) return;

        StringBuilder body = new StringBuilder();
        for (SmsMessage message : messages) {
            if (message.getMessageBody() != null) body.append(message.getMessageBody());
        }
        if (body.length() == 0) return;

        final PendingResult pending = goAsync();
        ExecutorService executor = Executors.newSingleThreadExecutor();
        executor.execute(() -> {
            try {
                GatewayApi.incoming(serverUrl, deviceToken, sender, body.toString());
            } catch (Exception ignored) {
                // Network failures are silent here; the gateway UI shows what arrived.
            } finally {
                pending.finish();
                executor.shutdown();
            }
        });
    }

    static boolean senderMatches(String sender, String allowed) {
        String s = sender.replaceAll("[^0-9+]", "");
        String a = allowed == null ? "" : allowed.replaceAll("[^0-9+]", "");
        if (s.isEmpty() || a.isEmpty()) return false;
        return s.equals(a) || s.endsWith(a) || a.endsWith(s);
    }
}
