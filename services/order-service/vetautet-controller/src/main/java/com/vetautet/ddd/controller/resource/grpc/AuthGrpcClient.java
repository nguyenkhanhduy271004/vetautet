package com.vetautet.ddd.controller.resource.grpc;

import com.vetautet.ddd.grpc.auth.AuthUserServiceGrpc;
import com.vetautet.ddd.grpc.auth.GetUserByIdRequest;
import com.vetautet.ddd.grpc.auth.UserInfo;
import io.grpc.StatusRuntimeException;
import lombok.extern.slf4j.Slf4j;
import net.devh.boot.grpc.client.inject.GrpcClient;
import org.springframework.stereotype.Component;

// Order service -> auth-service: defense-in-depth check before reserving stock for an order. The BFF
// already authenticated the caller, so an auth-service outage here fails open (logs and lets the
// order through) rather than taking down checkout because the identity service is slow/down.
@Slf4j
@Component
public class AuthGrpcClient {

    @GrpcClient("auth-service")
    private AuthUserServiceGrpc.AuthUserServiceBlockingStub authStub;

    public boolean isUserActive(Long userId) {
        try {
            UserInfo info = authStub.getUserById(GetUserByIdRequest.newBuilder().setUserId(userId).build());
            return info.getFound() && info.getActive();
        } catch (StatusRuntimeException e) {
            log.warn("Could not reach auth-service to verify user {} - allowing the order through: {}", userId, e.getStatus());
            return true;
        }
    }
}
