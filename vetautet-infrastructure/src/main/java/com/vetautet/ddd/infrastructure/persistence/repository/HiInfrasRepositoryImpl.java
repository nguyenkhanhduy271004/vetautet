package com.vetautet.ddd.infrastructure.persistence.repository;

import com.vetautet.ddd.domain.repository.HiDomainRepository;
import org.springframework.stereotype.Service;

@Service
public class HiInfrasRepositoryImpl implements HiDomainRepository {

    @Override
    public String sayHi(String who) {
        return "Hi " + who;
    }
}
