package com.vetautet.ddd.domain.port;

/** Publishes one message and blocks until the broker has accepted it (throws otherwise). */
public interface MessagePublisherPort {

    void publish(String topic, String key, String payload);
}
