package com.vetautet.ddd.infrastructure.config;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * MyBatis wiring, replacing the Spring Data JPA setup. Statements live in
 * {@code resources/mapper/*.xml} (see {@code mybatis.mapper-locations}).
 *
 * <p>MyBatis over JPA here because the hot path is a few very specific statements - a conditional
 * stock decrement, an INSERT IGNORE leaning on a UNIQUE key, a CAS UPDATE - and because dispatching
 * one statement to a different physical table per month is awkward under JPA, where the
 * entity-to-table binding is fixed at startup.
 */
@Configuration
@EnableTransactionManagement
@MapperScan(basePackages = "com.vetautet.ddd.infrastructure.persistence.mapper")
public class MyBatisConfig {
}
