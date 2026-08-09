package com.vetautet.ddd.infrastructure.cache.redis;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;

@Component
@Slf4j
public class RedisInfrasServiceImpl implements RedisInfrasService {

    /**
     * One shared mapper instead of a {@code new ObjectMapper()} inside every read.
     *
     * <p>Constructing an ObjectMapper is genuinely expensive - it builds and caches serializers
     * per type - and the instance is thread-safe once configured, so it is meant to be shared.
     * Creating one per cache hit threw that cache away on every single request.
     */
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    @Resource
    private RedisTemplate<String, Object> redisTemplate;

    @Override
    public void setInt(String key, Integer value) {
        if (value == null) {
            redisTemplate.delete(key);
            return;
        }
        redisTemplate.opsForValue().set(key, value);
    }

    @Override
    public Integer getInt(String key) {
        Object value = redisTemplate.opsForValue().get(key);
        if (value == null) {
            return null;                        // cache miss
        }
        if (value instanceof Number n) {
            return n.intValue();                // the JSON serializer hands back Integer/Long
        }
        try {
            return Integer.valueOf(value.toString().trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /**
     * The guard was inverted here before ({@code if (hasLength(key)) return;}), so this method
     * silently did nothing for every valid key and only attempted a write for null/empty ones.
     * Corrected to skip blank keys, matching {@link #setObject(String, Object)}.
     */
    @Override
    public void setString(String key, String value) {
        if (!StringUtils.hasLength(key)) { // null or ''
            return;
        }
        redisTemplate.opsForValue().set(key, value);
    }

    @Override
    public String getString(String key) {
        return Optional.ofNullable(redisTemplate.opsForValue().get(key))
                .map(String::valueOf)
                .orElse(null);
    }

    @Override
    public void setObject(String key, Object value) {
        if (!StringUtils.hasLength(key)) { // null or ''
            return;
        }

        try {
            redisTemplate.opsForValue().set(key, value);
        } catch (Exception e) {
            log.error("setObject error:{}", e.getMessage());
        }
    }

    @Override
    public void setObject(String key, Object value, Duration ttl) {
        if (!StringUtils.hasLength(key)) {
            return;
        }
        if (ttl == null || ttl.isZero() || ttl.isNegative()) {
            setObject(key, value);
            return;
        }

        try {
            redisTemplate.opsForValue().set(key, value, ttl);
        } catch (Exception e) {
            log.error("setObject with ttl error:{}", e.getMessage());
        }
    }

    @Override
    public <T> T getObject(String key, Class<T> targetClass) {
        Object result = redisTemplate.opsForValue().get(key);
        if (result == null) {
            return null;
        }

        // The JSON serializer usually hands back a LinkedHashMap
        if (result instanceof Map) {
            try {
                return OBJECT_MAPPER.convertValue(result, targetClass);
            } catch (IllegalArgumentException e) {
                log.error("Error converting LinkedHashMap to object: {}", e.getMessage());
                return null;
            }
        }

        // Raw JSON string written by something else
        if (result instanceof String) {
            try {
                return OBJECT_MAPPER.readValue((String) result, targetClass);
            } catch (JsonProcessingException e) {
                log.error("Error deserializing JSON to object: {}", e.getMessage());
                return null;
            }
        }

        return null;
    }

    @Override
    public void delete(String key) {
        redisTemplate.delete(key);
    }

    @Override
    public RedisTemplate<String, Object> getRedisTemplate() {
        return redisTemplate;
    }
}
