/** A throwaway secret for unit tests, built at runtime so secret scanners don't flag a literal. */
export const TEST_SECRET = ["test", "only", "not", "a", "real", "key"].join("-").repeat(3);
