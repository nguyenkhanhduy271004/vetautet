package com.xxxx.ddd.infrastructure.persistence.repository;

import com.xxxx.ddd.domian.repository.HiDomainRepository;
import org.springframework.stereotype.Service;

@Service
public class HiInfrasRepositoryImpl implements HiDomainRepository {

    @Override
    public String sayHi(String who) {
        return "Hi " + who;
    }
}
