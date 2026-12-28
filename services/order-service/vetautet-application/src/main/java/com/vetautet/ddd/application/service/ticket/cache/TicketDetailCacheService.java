package com.vetautet.ddd.application.service.ticket.cache;

import com.vetautet.ddd.application.model.cache.TicketDetailCache;
import com.vetautet.ddd.domain.model.entity.TicketDetail;
import com.vetautet.ddd.domain.service.TicketDetailDomainService;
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

    /** An entry without a ticket detail means the ticket does not exist. Never returns null. */
    public TicketDetailCache getTicketDetail(Long id, Long version) {
        TicketDetailCache local = localCache.get(id);
        if (local != null && (version == null || version <= local.getVersion())) {
            log.debug("Ticket {} from the local cache: versionUser: {}, versionLocal: {}", id, version, local.getVersion());
            return local;
        }

        TicketDetailCache shared = fromDistributedCache(id);
        if (shared != null) {
            return shared;
        }
        // Whoever cannot get the lock in time still needs an answer, so it asks the database itself.
        return loadLock.runExclusive(id, () -> loadAndCache(id), () -> loadAndCache(id));
    }

    private TicketDetailCache fromDistributedCache(Long id) {
        TicketDetailCache cached = distributedCache.get(id);
        // Missing tickets stay out of the local cache: guessed ids would only fill the memory.
        if (cached != null && cached.getTicketDetail() != null) {
            localCache.put(id, cached);
        }
        return cached;
    }

    private TicketDetailCache loadAndCache(Long id) {
        TicketDetailCache cached = fromDistributedCache(id);
        if (cached != null) {
            return cached;
        }

        TicketDetail fromDb = ticketDetailDomainService.getTicketDetailById(id);
        TicketDetailCache loaded = new TicketDetailCache()
                .withClone(fromDb)
                .withVersion(System.currentTimeMillis());
        distributedCache.put(id, loaded);
        if (fromDb != null) {
            localCache.put(id, loaded);
        }
        return loaded;
    }

    public void evict(Long id) {
        distributedCache.evict(id);
        localCache.invalidate(id);
    }
}
