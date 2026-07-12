package com.xxxx.ddd.application.service.ticket.cache;

import com.xxxx.ddd.application.model.cache.TicketDetailCache;
import com.xxxx.ddd.domain.model.entity.TicketDetail;
import com.xxxx.ddd.domain.service.TicketDetailDomainService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class TicketDetailCacheService {

    private final TicketDetailLocalCache localCache;
    private final TicketDetailDistributedCache distributedCache;
    private final TicketLoadLock loadLock;
    private final TicketDetailDomainService ticketDetailDomainService;

    public TicketDetailCacheService(TicketDetailLocalCache localCache,
                                    TicketDetailDistributedCache distributedCache,
                                    TicketLoadLock loadLock,
                                    TicketDetailDomainService ticketDetailDomainService) {
        this.localCache = localCache;
        this.distributedCache = distributedCache;
        this.loadLock = loadLock;
        this.ticketDetailDomainService = ticketDetailDomainService;
    }

    public TicketDetailCache getTicketDetail(Long id, Long version) {
        TicketDetailCache local = localCache.get(id);

        if (local != null) {
            if (version == null) {
                log.info("01: GET TICKET FROM LOCAL CACHE: versionUser: {}, versionLocal: {}", version, local.getVersion());
                return local;
            }

            if (version.equals(local.getVersion())) {
                log.info("02: GET TICKET FROM LOCAL CACHE: versionUser: {}, versionLocal: {}", version, local.getVersion());
                return local;
            }

            if (version < local.getVersion()) {
                log.info("03: GET TICKET FROM LOCAL CACHE: versionUser: {}, versionLocal: {}", version, local.getVersion());
                return local;
            }

            if (version > local.getVersion()) {
                log.info("04: GET TICKET FROM LOCAL CACHE: versionUser: {}, versionLocal: {}", version, local.getVersion());
                return distributedCache.get(id);
            }
        }


        return loadLock.runExclusive(id, () -> loadAndCache(id), () -> distributedCache.get(id));
    }

    private TicketDetailCache loadAndCache(Long id) {
        TicketDetailCache cached = distributedCache.get(id);
        if (cached != null) {
            localCache.put(id, cached);
            return cached;
        }

        TicketDetail fromDb = ticketDetailDomainService.getTicketDetailById(id);
        TicketDetailCache ticketDetailCache = new TicketDetailCache()
                .withClone(fromDb)
                .withVersion(System.currentTimeMillis());
        if (fromDb == null) {
            return null;
        }

        distributedCache.put(id, ticketDetailCache);
        localCache.put(id, ticketDetailCache);
        return ticketDetailCache;
    }

    public boolean orderTicket(Long id) {
        distributedCache.evict(id);
        localCache.invalidate(id);
        return true;
    }
}
