package com.xxxx.ddd.domian.service.impl;

import com.xxxx.ddd.domian.repository.HiDomainRepository;
import com.xxxx.ddd.domian.service.HiDomainService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class HiDomainServiceImpl implements HiDomainService {

    @Autowired
    private HiDomainRepository hiDomainRepository;

    @Override
    public String sayHi(String who) {
        return hiDomainRepository.sayHi(who);
    }
}
