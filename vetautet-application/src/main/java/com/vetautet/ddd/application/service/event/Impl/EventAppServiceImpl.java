package com.vetautet.ddd.application.service.event.Impl;

import com.vetautet.ddd.application.service.event.EventAppService;
import com.vetautet.ddd.domain.service.HiDomainService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class EventAppServiceImpl implements EventAppService {

    @Autowired
    private HiDomainService hiDomainService;

    @Override
    public String sayHello(String who) {

        return hiDomainService.sayHi(who);

    }
}
