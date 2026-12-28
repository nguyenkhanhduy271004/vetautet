package com.vetautet.ddd.controller.config;

import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.Set;

// gRPC equivalent of AdminAuthInterceptor: only the Admin* RPCs on OrderService require
// the "x-admin-token" metadata header; everything else passes through untouched.
@Slf4j
@Component
public class AdminTokenServerInterceptor implements ServerInterceptor {

    public static final Metadata.Key<String> ADMIN_TOKEN_HEADER =
            Metadata.Key.of("x-admin-token", Metadata.ASCII_STRING_MARSHALLER);

    private static final Set<String> ADMIN_METHODS =
            Set.of("AdminGetSaga", "AdminGetStock", "AdminEnsurePartitions", "AdminGetOverview", "AdminListOrders",
                    "AdminListPromotions", "AdminGetPromotion", "AdminSavePromotion", "AdminPublishPromotion",
                    "AdminDeletePromotion", "AdminListSellableItems",
                    "AdminListTrips", "AdminGetTrip", "AdminSaveTrip", "AdminCancelTrip", "AdminCheckTicket");

    @Value("${vetautet.admin.token:}")
    private String expectedToken;

    @Override
    public <ReqT, RespT> ServerCall.Listener<ReqT> interceptCall(
            ServerCall<ReqT, RespT> call, Metadata headers, ServerCallHandler<ReqT, RespT> next) {

        String bareMethodName = call.getMethodDescriptor().getBareMethodName();
        if (bareMethodName == null || !ADMIN_METHODS.contains(bareMethodName)) {
            return next.startCall(call, headers);
        }

        if (!StringUtils.hasText(expectedToken)) {
            log.warn("Admin gRPC method {} blocked: vetautet.admin.token is not configured", bareMethodName);
            call.close(Status.PERMISSION_DENIED.withDescription(
                    "Admin endpoints are disabled until vetautet.admin.token is configured"), new Metadata());
            return new ServerCall.Listener<>() {
            };
        }

        String providedToken = headers.get(ADMIN_TOKEN_HEADER);
        if (!expectedToken.equals(providedToken)) {
            log.warn("Admin gRPC method {} blocked: missing or invalid x-admin-token metadata", bareMethodName);
            call.close(Status.PERMISSION_DENIED.withDescription("Invalid or missing x-admin-token"), new Metadata());
            return new ServerCall.Listener<>() {
            };
        }

        return next.startCall(call, headers);
    }
}
