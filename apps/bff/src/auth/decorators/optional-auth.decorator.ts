import { SetMetadata } from '@nestjs/common';

export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';

// Lets a request without a token through as a guest (no request.user). A token that is sent must still
// be valid: an expired one answers 401, so a signed-in client refreshes instead of silently becoming a guest.
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);
