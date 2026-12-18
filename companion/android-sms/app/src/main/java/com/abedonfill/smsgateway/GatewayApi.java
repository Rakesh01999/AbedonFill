package com.abedonfill.smsgateway;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Minimal JSON-over-HTTP client for the local gateway.
 * Never logs message contents, PINs, passwords or tokens.
 */
public final class GatewayApi {
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 15000;
    private static final int MAX_RESPONSE_BYTES = 256 * 1024;

    private GatewayApi() {}

    public static String normalizeBaseUrl(String raw) {
        String value = raw == null ? "" : raw.trim();
        while (value.endsWith("/")) value = value.substring(0, value.length() - 1);
        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            throw new IllegalArgumentException("Gateway URL must start with http:// or https://");
        }
        return value;
    }

    private static JSONObject request(String method, String url, String bearer, JSONObject body) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(READ_TIMEOUT_MS);
            connection.setRequestProperty("Accept", "application/json");
            if (bearer != null && !bearer.isEmpty()) {
                connection.setRequestProperty("Authorization", "Bearer " + bearer);
            }
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = connection.getResponseCode();
            InputStream stream = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String text = readLimited(stream);
            JSONObject json = text.isEmpty() ? new JSONObject() : new JSONObject(text);
            if (code >= 400) {
                String error = json.optString("error", "Gateway error (HTTP " + code + ")");
                throw new IllegalStateException(error);
            }
            return json;
        } finally {
            connection.disconnect();
        }
    }

    private static String readLimited(InputStream stream) throws Exception {
        if (stream == null) return "";
        try (InputStream in = stream) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                if (buffer.size() + read > MAX_RESPONSE_BYTES) break;
                buffer.write(chunk, 0, read);
            }
            return buffer.toString(StandardCharsets.UTF_8.name());
        }
    }

    public static JSONObject pair(String baseUrl, String pairingToken, String deviceName) throws Exception {
        JSONObject body = new JSONObject();
        body.put("pairingToken", pairingToken);
        body.put("deviceName", deviceName);
        body.put("platform", "android");
        return request("POST", normalizeBaseUrl(baseUrl) + "/api/pair", null, body);
    }

    public static JSONArray jobs(String baseUrl, String deviceToken) throws Exception {
        return request("GET", normalizeBaseUrl(baseUrl) + "/api/device/jobs", deviceToken, null)
                .optJSONArray("jobs");
    }

    public static void report(String baseUrl, String deviceToken, String jobId, boolean sent) throws Exception {
        JSONObject body = new JSONObject();
        body.put("jobId", jobId);
        body.put("status", sent ? "sent" : "failed");
        request("POST", normalizeBaseUrl(baseUrl) + "/api/device/report", deviceToken, body);
    }

    public static void incoming(String baseUrl, String deviceToken, String sender, String message) throws Exception {
        JSONObject body = new JSONObject();
        body.put("sender", sender);
        body.put("body", message);
        request("POST", normalizeBaseUrl(baseUrl) + "/api/device/incoming", deviceToken, body);
    }

    public static void heartbeat(String baseUrl, String deviceToken) throws Exception {
        request("POST", normalizeBaseUrl(baseUrl) + "/api/device/heartbeat", deviceToken, new JSONObject());
    }
}
