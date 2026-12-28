# 0226 Shared-browser API schemas

The generated OpenAPI document describes the public room shared-browser lifecycle using the shared status and screen-preset constants. It includes the start and controller request shapes, session responses and the join response.

The join response contains a gateway path and expiry. Its short-lived token is delivered in an HttpOnly cookie and is never part of the JSON schema. Internal gateway routes remain excluded.

API typecheck and build passed. Runtime document delivery remains unverified.
