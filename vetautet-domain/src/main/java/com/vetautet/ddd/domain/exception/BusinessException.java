package com.vetautet.ddd.domain.exception;

/**
 * An anticipated business failure (sold out, over the per-user limit, unknown order...).
 *
 * <p>The saga treats this as definitive and compensates instead of retrying; infrastructure
 * errors are the opposite.
 */
public class BusinessException extends RuntimeException {

    private final String code;

    public BusinessException(String code, String message) {
        super(message);
        this.code = code;
    }

    public BusinessException(String code, String message, Throwable cause) {
        super(message, cause);
        this.code = code;
    }

    public String getCode() {
        return code;
    }
}
