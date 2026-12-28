# PostgreSQL transaction query ordering

The pg client uses one connection per transaction. Account export collectors, room seat counts, screening serialization and account-deletion room discovery previously started multiple queries on that connection with Promise.all. Await those queries sequentially while retaining the transaction and existing output.

A staging log contained a pg overlapping-query deprecation warning. The log did not identify the call site, so it does not prove which operation produced it. The source changes have not been deployed or verified against staging.
