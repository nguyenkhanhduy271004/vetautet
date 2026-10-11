package com.vetautet.ddd.controller.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Gate for {@code /api/admin/**}. Requires header {@code X-Admin-Token} to match
 * {@code vetautet.admin.token}. No token configured means the route is closed, not open - an
 * unset secret must never silently mean "no auth".
 */
@Component
@Slf4j
public class AdminAuthInterceptor implements HandlerInterceptor {

    private static final String TOKEN_HEADER = "X-Admin-Token";

    @Value("${vetautet.admin.token:}")
    private String expectedToken;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if (!StringUtils.hasText(expectedToken)) {
            log.warn("Admin route {} blocked: vetautet.admin.token is not configured", request.getRequestURI());
            response.sendError(HttpServletResponse.SC_FORBIDDEN, "Admin endpoints are disabled until vetautet.admin.token is configured");
            return false;
        }

        String providedToken = request.getHeader(TOKEN_HEADER);
        if (!expectedToken.equals(providedToken)) {
            log.warn("Admin route {} blocked: missing or invalid {} header", request.getRequestURI(), TOKEN_HEADER);
            response.sendError(HttpServletResponse.SC_FORBIDDEN, "Invalid or missing " + TOKEN_HEADER);
            return false;
        }

        return true;
    }
}
