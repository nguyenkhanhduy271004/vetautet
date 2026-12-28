package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.port.DistributedLockPort;
import com.vetautet.ddd.domain.port.ObjectCachePort;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TicketDetailCacheServiceTest {

    private final TicketDetailDomainService database = mock(TicketDetailDomainService.class);
    private final Map<String, Object> redis = new HashMap<>();
    private final Map<String, Duration> ttls = new HashMap<>();
    private boolean lockFree = true;
    private TicketDetailCacheService service;

    @BeforeEach
    void setUp() {
        service = newInstance();
        when(database.getTicketDetailById(1L)).thenReturn(new TicketDetail().setId(1L));
    }

    @Test
    void loadsOnceThenServesFromTheCachesAndExpires() {
        service.getTicketDetail(1L, null);
        service.getTicketDetail(1L, null);
        newInstance().getTicketDetail(1L, null); // another server: empty local cache, same Redis

        verify(database, times(1)).getTicketDetailById(1L);
        assertEquals(1, ttls.size());
        ttls.values().forEach(ttl -> assertEquals(Duration.ofMinutes(5), ttl));
    }

    @Test
    void aBusyLockStillGetsAnAnswer() {
        lockFree = false;
        assertNotNull(service.getTicketDetail(1L, null).getTicketDetail());
    }

    @Test
    void aNewerVersionThanEveryCacheReloadsOnceRedisExpired() {
        service.getTicketDetail(1L, null);
        redis.clear();
        assertNotNull(service.getTicketDetail(1L, Long.MAX_VALUE).getTicketDetail());
    }

    @Test
    void aMissingTicketIsRememberedBriefly() {
        assertNull(service.getTicketDetail(404L, null).getTicketDetail());
        assertNull(service.getTicketDetail(404L, null).getTicketDetail());

        verify(database, times(1)).getTicketDetailById(404L);
        ttls.values().forEach(ttl -> assertEquals(Duration.ofSeconds(30), ttl));
    }

    private TicketDetailCacheService newInstance() {
        ObjectCachePort cache = new ObjectCachePort() {
            @Override
            public <T> T get(String key, Class<T> type) {
                return type.cast(redis.get(key));
            }

            @Override
            public void put(String key, Object value, Duration ttl) {
                redis.put(key, value);
                ttls.put(key, ttl);
            }

            @Override
            public void evict(String key) {
                redis.remove(key);
            }
        };
        DistributedLockPort lock = new DistributedLockPort() {
            @Override
            public <T> T runExclusive(String key, long wait, long lease, Supplier<T> acquired, Supplier<T> busy) {
                return lockFree ? acquired.get() : busy.get();
            }
        };
        return new TicketDetailCacheService(new TicketDetailLocalCache(), new TicketDetailDistributedCache(cache),
                new TicketLoadLock(lock), database);
    }
}
