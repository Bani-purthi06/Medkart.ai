# Redis key design

| Key | Value | TTL | Owner | Purpose |
|---|---|---|---|---|
| `compare:<medicine>:<platform>` | JSON compare result | 5 h | cache-service | Cached comparison results |
| `auth:revoked:<jti>` | `1` | until the refresh token's own expiry | auth-service | Marks a refresh token as used or logged out. Written with `SET NX`, so only the first use of a refresh token succeeds (rotation); a second use is rejected. |

New keys go in this table with their owning service and TTL.
