use reqwest::Method;
use serde_json::Value;
use tauri::State;

use crate::{current_config, request_json, ApiError, DesktopApiState};

const MAX_PAGE: u32 = 500;
const MAX_RESULTS: usize = 20;
const MAX_GENRES: usize = 30;
const MAX_CAST: usize = 12;

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_discovery_trending(
    page: u32,
    window: String,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_page(page)?;
    if window != "day" && window != "week" {
        return Err(ApiError::validation("Trending window must be day or week."));
    }

    let path = format!("discovery/trending?page={page}&window={window}");
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_page_response(result, page, None)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_discovery_search(
    query: String,
    media_type: String,
    page: u32,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    validate_page(page)?;
    let query = query.trim();
    if query.is_empty() || query.chars().count() > 120 || contains_control(query) {
        return Err(ApiError::validation(
            "Search query must contain 1 to 120 characters.",
        ));
    }
    let expected_media_type = match media_type.as_str() {
        "all" => None,
        "movie" | "tv" => Some(media_type.as_str()),
        _ => {
            return Err(ApiError::validation(
                "Media type must be all, movie, or tv.",
            ));
        }
    };

    let path = format!(
        "discovery/search?query={}&mediaType={media_type}&page={page}",
        encode_query(query)
    );
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_page_response(result, page, expected_media_type)
}

#[tauri::command(rename_all = "camelCase")]
pub(super) async fn desktop_discovery_details(
    media_type: String,
    id: u32,
    state: State<'_, DesktopApiState>,
) -> Result<Value, ApiError> {
    if media_type != "movie" && media_type != "tv" {
        return Err(ApiError::validation("Media type must be movie or tv."));
    }
    if id == 0 || id > i32::MAX as u32 {
        return Err(ApiError::validation("Media identifier is invalid."));
    }

    let path = format!("discovery/{media_type}/{id}");
    let result = request_json(&current_config(&state)?, Method::GET, &path, None).await?;
    validate_detail_response(result, &media_type)
}

pub(super) fn validate_page_response(
    value: Value,
    requested_page: u32,
    expected_media_type: Option<&str>,
) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if !has_exact_keys(object, &["available", "page", "totalPages", "results"]) {
        return Err(ApiError::response());
    }
    let available = object
        .get("available")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let page =
        positive_bounded_integer(object.get("page"), MAX_PAGE).ok_or_else(ApiError::response)?;
    bounded_integer(object.get("totalPages"), 0, MAX_PAGE).ok_or_else(ApiError::response)?;
    let results = object
        .get("results")
        .and_then(Value::as_array)
        .filter(|results| results.len() <= MAX_RESULTS)
        .ok_or_else(ApiError::response)?;
    if page != requested_page || (!available && !results.is_empty()) {
        return Err(ApiError::response());
    }

    for result in results {
        validate_item(result, expected_media_type)?;
    }
    Ok(value)
}

fn validate_detail_response(value: Value, expected_media_type: &str) -> Result<Value, ApiError> {
    let object = value.as_object().ok_or_else(ApiError::response)?;
    if !has_exact_keys(object, &["available", "media"]) {
        return Err(ApiError::response());
    }
    let available = object
        .get("available")
        .and_then(Value::as_bool)
        .ok_or_else(ApiError::response)?;
    let media = object.get("media").ok_or_else(ApiError::response)?;
    if media.is_null() {
        return Ok(value);
    }
    if !available {
        return Err(ApiError::response());
    }
    validate_detail(media, expected_media_type)?;
    Ok(value)
}

fn validate_item(value: &Value, expected_media_type: Option<&str>) -> Result<(), ApiError> {
    let item = value.as_object().ok_or_else(ApiError::response)?;
    if !has_exact_keys(
        item,
        &[
            "id",
            "mediaType",
            "title",
            "overview",
            "posterUrl",
            "backdropUrl",
            "releaseDate",
            "genreIds",
            "rating",
            "voteCount",
        ],
    ) {
        return Err(ApiError::response());
    }
    positive_bounded_integer(item.get("id"), i32::MAX as u32).ok_or_else(ApiError::response)?;
    let media_type = item
        .get("mediaType")
        .and_then(Value::as_str)
        .filter(|value| *value == "movie" || *value == "tv")
        .ok_or_else(ApiError::response)?;
    if expected_media_type.is_some_and(|expected| expected != media_type) {
        return Err(ApiError::response());
    }
    let title = item.get("title").and_then(Value::as_str);
    if title.is_none_or(|title| contains_control(title)) {
        return Err(ApiError::response());
    }
    validate_text(item.get("title"), 1, 300, true).ok_or_else(ApiError::response)?;
    validate_text(item.get("overview"), 0, 4_000, false).ok_or_else(ApiError::response)?;
    validate_image_url(item.get("posterUrl")).ok_or_else(ApiError::response)?;
    validate_image_url(item.get("backdropUrl")).ok_or_else(ApiError::response)?;
    validate_date(item.get("releaseDate")).ok_or_else(ApiError::response)?;

    let genre_ids = item
        .get("genreIds")
        .and_then(Value::as_array)
        .filter(|ids| ids.len() <= MAX_GENRES)
        .ok_or_else(ApiError::response)?;
    if genre_ids
        .iter()
        .any(|id| positive_bounded_integer(Some(id), i32::MAX as u32).is_none())
    {
        return Err(ApiError::response());
    }
    let rating = item.get("rating").ok_or_else(ApiError::response)?;
    if !rating.is_null()
        && !rating
            .as_f64()
            .is_some_and(|rating| rating.is_finite() && (0.0..=10.0).contains(&rating))
    {
        return Err(ApiError::response());
    }
    bounded_integer(item.get("voteCount"), 0, i32::MAX as u32).ok_or_else(ApiError::response)?;
    Ok(())
}

fn validate_detail(value: &Value, expected_media_type: &str) -> Result<(), ApiError> {
    let detail = value.as_object().ok_or_else(ApiError::response)?;
    if !has_exact_keys(
        detail,
        &[
            "id",
            "mediaType",
            "title",
            "overview",
            "posterUrl",
            "backdropUrl",
            "releaseDate",
            "genreIds",
            "rating",
            "voteCount",
            "genres",
            "cast",
            "trailer",
            "runtimeMinutes",
            "seasons",
            "episodeRuntimeMinutes",
        ],
    ) {
        return Err(ApiError::response());
    }
    validate_item(value, Some(expected_media_type))?;

    let genres = detail
        .get("genres")
        .and_then(Value::as_array)
        .filter(|genres| genres.len() <= MAX_GENRES)
        .ok_or_else(ApiError::response)?;
    for genre in genres {
        let genre = genre.as_object().ok_or_else(ApiError::response)?;
        if !has_exact_keys(genre, &["id", "name"]) {
            return Err(ApiError::response());
        }
        positive_bounded_integer(genre.get("id"), i32::MAX as u32)
            .ok_or_else(ApiError::response)?;
        validate_text(genre.get("name"), 1, 80, false).ok_or_else(ApiError::response)?;
    }

    let cast = detail
        .get("cast")
        .and_then(Value::as_array)
        .filter(|cast| cast.len() <= MAX_CAST)
        .ok_or_else(ApiError::response)?;
    for member in cast {
        let member = member.as_object().ok_or_else(ApiError::response)?;
        if !has_exact_keys(member, &["id", "name", "character", "profileUrl"]) {
            return Err(ApiError::response());
        }
        positive_bounded_integer(member.get("id"), i32::MAX as u32)
            .ok_or_else(ApiError::response)?;
        validate_text(member.get("name"), 1, 120, false).ok_or_else(ApiError::response)?;
        validate_optional_text(member.get("character"), 160).ok_or_else(ApiError::response)?;
        validate_image_url(member.get("profileUrl")).ok_or_else(ApiError::response)?;
    }
    validate_trailer(detail.get("trailer")).ok_or_else(ApiError::response)?;
    validate_optional_positive_bounded_integer(detail.get("runtimeMinutes"), 1_440)
        .ok_or_else(ApiError::response)?;
    validate_optional_bounded_integer(detail.get("seasons"), 0, 500)
        .ok_or_else(ApiError::response)?;
    validate_optional_positive_bounded_integer(detail.get("episodeRuntimeMinutes"), 1_440)
        .ok_or_else(ApiError::response)?;
    Ok(())
}

fn has_exact_keys(object: &serde_json::Map<String, Value>, keys: &[&str]) -> bool {
    object.len() == keys.len() && keys.iter().all(|key| object.contains_key(*key))
}

fn positive_bounded_integer(value: Option<&Value>, maximum: u32) -> Option<u32> {
    let number = value?.as_u64()?;
    (number > 0 && number <= u64::from(maximum)).then_some(number as u32)
}

fn bounded_integer(value: Option<&Value>, minimum: u32, maximum: u32) -> Option<u32> {
    let number = value?.as_u64()?;
    (number >= u64::from(minimum) && number <= u64::from(maximum)).then_some(number as u32)
}

fn validate_text(value: Option<&Value>, min: usize, max: usize, trim: bool) -> Option<()> {
    let value = value?.as_str()?;
    let length = value.encode_utf16().count();
    if length < min || length > max || (trim && value.trim() != value) {
        return None;
    }
    Some(())
}

fn validate_optional_text(value: Option<&Value>, max: usize) -> Option<()> {
    match value? {
        Value::Null => Some(()),
        value => validate_text(Some(value), 0, max, false),
    }
}

fn contains_control(value: &str) -> bool {
    value.chars().any(|character| {
        let code = character as u32;
        (code <= 0x1f) || (0x7f..=0x9f).contains(&code)
    })
}

fn validate_image_url(value: Option<&Value>) -> Option<()> {
    let value = value?;
    if value.is_null() {
        return Some(());
    }
    let raw = value.as_str()?;
    if raw.encode_utf16().count() > 2_048 {
        return None;
    }
    let url = reqwest::Url::parse(raw).ok()?;
    (url.scheme() == "https"
        && url.host_str() == Some("image.tmdb.org")
        && url.username().is_empty()
        && url.password().is_none())
    .then_some(())
}

fn validate_date(value: Option<&Value>) -> Option<()> {
    let value = value?;
    if value.is_null() {
        return Some(());
    }
    let date = value.as_str()?;
    let bytes = date.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return None;
    }
    let year = parse_digits(&bytes[0..4])?;
    let month = parse_digits(&bytes[5..7])?;
    let day = parse_digits(&bytes[8..10])?;
    if year == 0 || !(1..=12).contains(&month) {
        return None;
    }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap => 29,
        2 => 28,
        _ => return None,
    };
    (day > 0 && day <= days_in_month).then_some(())
}

fn parse_digits(value: &[u8]) -> Option<u32> {
    if !value.iter().all(u8::is_ascii_digit) {
        return None;
    }
    value.iter().try_fold(0u32, |total, digit| {
        total.checked_mul(10)?.checked_add(u32::from(*digit - b'0'))
    })
}

fn validate_trailer(value: Option<&Value>) -> Option<()> {
    let value = value?;
    if value.is_null() {
        return Some(());
    }
    let trailer = value.as_object()?;
    if !has_exact_keys(trailer, &["name", "key"]) {
        return None;
    }
    validate_text(trailer.get("name"), 1, 160, false)?;
    let key = trailer.get("key")?.as_str()?;
    (key.len() == 11
        && key.bytes().all(|character| {
            character.is_ascii_alphanumeric() || character == b'_' || character == b'-'
        }))
    .then_some(())
}

fn validate_optional_positive_bounded_integer(value: Option<&Value>, max: u32) -> Option<()> {
    match value? {
        Value::Null => Some(()),
        value => positive_bounded_integer(Some(value), max).map(|_| ()),
    }
}

fn validate_optional_bounded_integer(value: Option<&Value>, min: u32, max: u32) -> Option<()> {
    match value? {
        Value::Null => Some(()),
        value => bounded_integer(Some(value), min, max).map(|_| ()),
    }
}

pub(super) fn validate_page(page: u32) -> Result<(), ApiError> {
    if !(1..=MAX_PAGE).contains(&page) {
        return Err(ApiError::validation("Page must be between 1 and 500."));
    }
    Ok(())
}

fn encode_query(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || b"-._~".contains(&byte) {
            encoded.push(char::from(byte));
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}
