use reqwest::Url;

use super::{ApiConfig, ApiError};

impl ApiConfig {
    /// Resolve only application-relative paths against the configured, validated origin.
    pub(super) fn api_url(&self, path: &str) -> Result<Url, ApiError> {
        let route = path.split('?').next().ok_or_else(ApiError::internal)?;
        let lower_route = route.to_ascii_lowercase();
        if route.is_empty()
            || route.starts_with('/')
            || route.contains('\\')
            || path.contains('#')
            || route
                .split('/')
                .any(|segment| matches!(segment, "" | "." | ".."))
            || ["%2f", "%5c", "%2e", "%25"]
                .iter()
                .any(|encoded| lower_route.contains(encoded))
        {
            return Err(ApiError::internal());
        }
        let base = self
            .base_url
            .join("v1/")
            .map_err(|_| ApiError::internal())?;
        let url = base.join(path).map_err(|_| ApiError::internal())?;
        if url.origin() != self.base_url.origin() || !url.path().starts_with("/v1/") {
            return Err(ApiError::internal());
        }
        Ok(url)
    }
}
