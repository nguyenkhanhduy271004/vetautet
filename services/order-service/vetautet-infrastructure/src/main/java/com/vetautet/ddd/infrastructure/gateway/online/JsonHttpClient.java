package com.vetautet.ddd.infrastructure.gateway.online;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.vetautet.ddd.domain.gateway.OnlinePaymentProvider.ProviderException;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

@Component
class JsonHttpClient {

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    /** Providers describe refusals in the body, whatever the HTTP status, so the body is always returned. */
    JSONObject post(String url, Map<String, ?> body, Duration timeout) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(timeout)
                .header("Content-Type", "application/json; charset=UTF-8")
                .POST(HttpRequest.BodyPublishers.ofString(JSON.toJSONString(body)))
                .build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            JSONObject json = JSON.parseObject(response.body());
            if (json == null) {
                throw new ProviderException("Empty answer from " + url + " - HTTP " + response.statusCode());
            }
            return json;
        } catch (IOException e) {
            throw new ProviderException("No answer from " + url, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException("Interrupted while calling " + url, e);
        } catch (com.alibaba.fastjson.JSONException e) {
            throw new ProviderException("Answer from " + url + " is not JSON", e);
        }
    }
}
