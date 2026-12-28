mod account;
mod account_deletion;
mod account_email_change;
mod account_export;
mod account_sessions;
mod api_config;
mod api_transport;
mod direct_message_reactions;
mod direct_calls;
mod discovery;
mod discovery_genres;
mod discovery_privacy;
mod external_url;
mod global_push_to_talk;
mod guest_access;
mod launch_behavior;
mod media_library;
mod media_library_download;
mod media_download_cancellation;
mod media_download_cache;
mod media_library_response;
mod media_library_subtitles;
mod room_queue_subtitles;
mod subtitle_contract;
mod media_upload_file;
mod media_uploads;
mod message_attachments;
mod message_reaction_contract;
mod notification_event_preferences;
mod native_notifications;
mod notifications;
mod unified_notification_preferences;
mod password_recovery;
mod personal_watchlist;
mod playback;
mod playback_completion;
mod playback_request;
mod playback_response;
mod playback_stream;
mod peer_range_bridge;
mod peer_signaling;
mod private_playback;
mod profile_photos;
mod queue;
mod queue_response;
mod room_access;
mod room_activity;
mod room_play_activities;
mod room_bans;
mod room_capacity;
mod room_chat;
mod room_chat_events;
mod room_chat_message_contract;
mod room_chat_permissions;
mod room_chat_clear;
mod room_chat_typing;
mod room_chat_typing_contract;
mod room_favorites;
mod room_invite_management;
mod room_invites;
mod room_livekit;
mod room_media_shares;
mod room_members;
mod room_media_picks;
mod room_message_mutations;
mod room_message_report_contract;
mod room_message_reports;
mod room_report_escalation;
mod room_message_pins;
mod room_message_reads;
mod room_message_search;
mod room_metadata;
mod room_ownership;
mod room_password;
mod room_playback_permissions;
mod room_presence;
mod room_queue_suggestions;
mod room_reactions;
mod room_screenings;
mod room_targeted_invitations;
mod room_title_color;
mod rooms;
mod screening_response;
mod shared_browser;
mod shared_browser_options;
mod shared_browser_bridge;
mod shared_browser_response;
mod social;
mod sse;
mod system_tray;
mod validation;
mod watch_history;
mod watchlist;
mod window_state;
mod webview_media_permissions;
mod youtube_playback;
mod youtube_playback_response;
mod youtube_playlist;
mod youtube_playlist_response;
mod youtube_video_response;
mod youtube_search;
mod youtube_search_response;

use api_transport::DesktopApiState;
pub(crate) use api_transport::{
    current_config, request_account_deletion, request_bounded_bytes, request_empty, request_json,
    request_json_with_limits, request_media_download, request_no_content, request_no_content_json,
    request_playback_range, request_room_playback_info, request_room_playback_range,
    ApiConfig, ApiError,
};
use tauri::Manager;
pub(crate) use validation::{
    valid_utc_timestamp, validate_media_title, validate_media_url, validate_room_id, validate_text,
};
#[tauri::command(rename_all = "camelCase")]
fn desktop_runtime_info(app: tauri::AppHandle) -> String {
    format!(
        "Version {} · {} / {}",
        app.package_info().version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    )
}

pub fn run() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("watch-private", |context, request, responder| {
            private_playback::protocol::handle_protocol(
                context.app_handle().clone(), context.webview_label() == "main", request, responder,
            );
        })
        .register_asynchronous_uri_scheme_protocol("watch-peer", |context, request, responder| {
            peer_range_bridge::handle_protocol(
                context.app_handle().clone(), context.webview_label() == "main", request, responder,
            );
        })
        .on_permission_request(|_, kind| webview_media_permissions::permission_response(kind))
        .manage(DesktopApiState::default())
        .manage(global_push_to_talk::GlobalPushToTalk::default())
        .manage(window_state::WindowStateRuntime::default())
        .manage(media_upload_file::MediaUploadDropState::default())
        .manage(social::direct_message_events::DirectMessageEventsRuntime::default())
        .manage(social::direct_message_typing::DirectMessageTypingRuntime::default())
        .manage(room_chat_events::RoomChatEventsRuntime::default())
        .setup(|app| {
            system_tray::install(app)?;
            window_state::restore(app.handle());
            launch_behavior::apply_on_launch(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            window_state::on_window_event(window, event);
            if window.label() == "main" {
                match event {
                    tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => {
                        window
                            .state::<media_upload_file::MediaUploadDropState>()
                            .remember_dropped_paths(paths);
                    }
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            desktop_runtime_info,
            global_push_to_talk::desktop_start_global_ptt,
            global_push_to_talk::desktop_stop_global_ptt,
            launch_behavior::desktop_get_launch_behavior,
            launch_behavior::desktop_set_launch_behavior,
            api_config::desktop_set_api_url,
            api_config::desktop_check_api,
            account::desktop_login,
            account::desktop_register,
            password_recovery::desktop_request_password_reset,
            account::desktop_update_profile,
            account::desktop_me,
            account::desktop_get_settings,
            account::desktop_update_settings,
            account::desktop_update_data_saver_mode,
            account::desktop_update_youtube_controls_mode,
            account::desktop_update_custom_status,
            discovery_privacy::desktop_get_discovery_privacy,
            discovery_privacy::desktop_update_discovery_privacy,
            account::desktop_logout,
            account_deletion::desktop_delete_account,
            account_email_change::desktop_request_account_email_change,
            account_export::desktop_export_account_data,
            profile_photos::desktop_get_profile_photo,
            profile_photos::desktop_get_visible_profile_photo,
            profile_photos::desktop_save_profile_photo,
            profile_photos::desktop_remove_profile_photo,
            account_sessions::desktop_list_account_sessions,
            account_sessions::desktop_revoke_account_session,
            account_sessions::desktop_revoke_other_account_sessions,
            rooms::desktop_list_rooms,
            rooms::desktop_create_room,
            rooms::desktop_room_detail,
            room_livekit::desktop_room_livekit_token,
            room_media_shares::desktop_share_media_to_room,
            private_playback::commands::desktop_open_private_playback,
            private_playback::room_commands::desktop_open_room_media_playback,
            private_playback::commands::desktop_close_private_playback,
            private_playback::commands::desktop_private_subtitle_list,
            private_playback::commands::desktop_private_subtitle_content,
            direct_calls::desktop_open_direct_calls,
            direct_calls::desktop_start_direct_call,
            direct_calls::desktop_update_direct_call,
            direct_calls::desktop_direct_call_token,
            watchlist::desktop_list_watchlist,
            watchlist::desktop_add_watchlist_item,
            watchlist::desktop_remove_watchlist_item,
            personal_watchlist::desktop_list_personal_watchlist,
            personal_watchlist::desktop_add_personal_watchlist_item,
            personal_watchlist::desktop_remove_personal_watchlist_item,
            personal_watchlist::desktop_open_personal_watchlist_url,
            external_url::desktop_open_message_link,
            discovery::desktop_discovery_trending,
            discovery::desktop_discovery_search,
            discovery::desktop_discovery_details,
            discovery_genres::desktop_discovery_genres,
            discovery_genres::desktop_browse_discovery_genre,
            guest_access::desktop_start_guest,
            guest_access::desktop_upgrade_guest,
            guest_access::desktop_resend_guest_verification,
            guest_access::desktop_clear_guest,
            guest_access::desktop_join_guest_invite,
            guest_access::desktop_get_guest_room,
            guest_access::desktop_check_guest_youtube,
            guest_access::desktop_promote_guest_room,
            notifications::desktop_list_notifications,
            native_notifications::desktop_native_notification_available,
            native_notifications::desktop_show_native_notification,
            shared_browser::desktop_get_shared_browser,
            shared_browser_options::desktop_shared_browser_options,
            shared_browser_options::desktop_shared_browser_cloud_profiles,
            shared_browser_options::desktop_shared_browser_screen_presets,
            shared_browser::desktop_start_shared_browser,
            shared_browser::desktop_set_shared_browser_controller,
            shared_browser::desktop_stop_shared_browser,
            shared_browser_bridge::desktop_open_shared_browser_viewer,
            shared_browser_bridge::desktop_close_shared_browser_viewer,
            peer_signaling::desktop_send_peer_signal,
            peer_signaling::desktop_receive_peer_signals,
            peer_range_bridge::desktop_open_peer_range,
            peer_range_bridge::desktop_close_peer_range,
            peer_range_bridge::desktop_respond_peer_range,
            private_playback::relay::desktop_open_room_hls_relay,
            private_playback::relay_publish::desktop_create_room_hls_relay,
            private_playback::relay_publish::desktop_upload_room_hls_relay,
            private_playback::relay_publish::desktop_read_room_hls_relay,
            private_playback::relay_publish::desktop_stop_room_hls_relay,
            notifications::desktop_mark_notification_read,
            notifications::desktop_mark_all_notifications_read,
            notifications::desktop_get_notification_preferences,
            notifications::desktop_update_notification_preferences,
            unified_notification_preferences::desktop_get_unified_notification_preferences,
            unified_notification_preferences::desktop_update_unified_notification_preferences,
            notification_event_preferences::desktop_get_notification_event_preference,
            notification_event_preferences::desktop_update_notification_event_preference,
            watch_history::desktop_list_watch_history,
            watch_history::desktop_record_watch_history,
            watch_history::desktop_remove_watch_history_item,
            watch_history::desktop_clear_watch_history,
            media_library::desktop_list_media_library,
            media_library_subtitles::desktop_list_library_subtitles,
            media_library_subtitles::desktop_add_library_subtitle,
            media_library_subtitles::desktop_delete_library_subtitle,
            room_queue_subtitles::desktop_list_queue_subtitles,
            room_queue_subtitles::desktop_add_queue_subtitle,
            room_queue_subtitles::desktop_delete_queue_subtitle,
            room_queue_subtitles::desktop_queue_subtitle_content,
            media_library::desktop_delete_media_asset,
            media_library::desktop_list_media_uploads,
            media_library::desktop_cancel_media_upload,
            media_library_download::desktop_download_media_asset,
            media_download_cancellation::desktop_cancel_media_download,
            media_download_cache::desktop_clear_media_download_cache,
            media_uploads::desktop_media_file_info,
            media_uploads::desktop_create_media_upload,
            media_uploads::desktop_get_media_upload,
            media_uploads::desktop_upload_media_file,
            playback::desktop_get_playback,
            playback::desktop_control_playback,
            playback_completion::desktop_complete_playback,
            youtube_playback::desktop_check_youtube_playback_eligibility,
            youtube_playlist::desktop_browse_youtube_playlist,
            youtube_search::desktop_search_youtube,
            playback_stream::desktop_playback_stream_token,
            playback_stream::desktop_stop_playback_stream,
            queue::desktop_get_queue,
            queue::desktop_add_queue_item,
            queue::desktop_import_queue_items,
            queue::desktop_remove_queue_item,
            queue::desktop_move_queue_item,
            queue::desktop_next_queue_item,
            room_chat::desktop_room_messages,
            room_chat::desktop_post_room_message,
            message_attachments::desktop_upload_message_attachment,
            message_attachments::desktop_discard_message_attachment,
            message_attachments::desktop_download_message_attachment,
            room_message_mutations::desktop_edit_room_message,
            room_message_mutations::desktop_delete_room_message,
            room_message_mutations::desktop_room_message_changes,
            room_message_reads::desktop_mark_room_message_read,
            room_message_reads::desktop_room_message_receipts,
            room_message_pins::desktop_list_room_message_pins,
            room_message_pins::desktop_pin_room_message,
            room_message_pins::desktop_unpin_room_message,
            room_message_search::desktop_search_room_messages,
            room_chat_typing::desktop_set_room_chat_typing,
            room_chat_events::desktop_start_room_chat_events_stream,
            room_chat_events::desktop_stop_room_chat_events_stream,
            room_reactions::desktop_list_room_message_reactions,
            room_reactions::desktop_set_room_message_reaction,
            room_activity::desktop_list_room_activity,
            room_play_activities::desktop_room_play_activity_current,
            room_play_activities::desktop_room_play_activity_create,
            room_play_activities::desktop_room_play_activity_command,
            room_bans::desktop_list_room_bans,
            room_bans::desktop_ban_room_member,
            room_bans::desktop_unban_room_member,
            room_access::desktop_set_room_locked,
            direct_message_reactions::desktop_list_direct_message_reactions,
            direct_message_reactions::desktop_set_direct_message_reaction,
            room_screenings::desktop_list_room_screenings,
            room_screenings::desktop_create_room_screening,
            room_screenings::desktop_respond_room_screening,
            room_screenings::desktop_cancel_room_screening,
            room_queue_suggestions::desktop_list_room_queue_suggestions,
            room_queue_suggestions::desktop_create_room_queue_suggestion,
            room_queue_suggestions::desktop_remove_room_queue_suggestion,
            room_queue_suggestions::desktop_approve_room_queue_suggestion,
            room_message_reports::desktop_submit_room_message_report,
            room_message_reports::desktop_list_room_message_reports,
            room_message_reports::desktop_review_room_message_report,
            room_report_escalation::desktop_escalate_room_message_report,
            room_capacity::desktop_set_room_capacity,
            room_chat_permissions::desktop_get_room_chat_permissions,
            room_chat_permissions::desktop_set_room_chat_permissions,
            room_chat_clear::desktop_clear_room_chat,
            room_playback_permissions::desktop_get_room_playback_permissions,
            room_playback_permissions::desktop_set_room_playback_permissions,
            room_favorites::desktop_set_room_favorite,
            room_ownership::desktop_transfer_room_ownership,
            social::friends::desktop_list_friends,
            social::friend_search::desktop_search_friends,
            social::friends::desktop_send_friend_request,
            social::friends::desktop_accept_friend_request,
            social::friends::desktop_remove_friend_request,
            social::friends::desktop_remove_friend,
            social::blocks::desktop_list_blocks,
            social::blocks::desktop_create_block,
            social::blocks::desktop_remove_block,
            social::direct_messages::desktop_list_direct_conversations,
            social::direct_messages::desktop_open_direct_conversation,
            social::direct_messages::desktop_direct_message_page,
            social::direct_messages::desktop_post_direct_message,
            social::direct_messages::desktop_edit_direct_message,
            social::direct_messages::desktop_delete_direct_message,
            social::direct_messages::desktop_direct_message_changes,
            social::direct_message_pins::desktop_list_direct_message_pins,
            social::direct_message_pins::desktop_set_direct_message_pin,
            social::direct_message_search::desktop_search_direct_messages,
            social::direct_message_events::desktop_start_direct_message_events_stream,
            social::direct_message_events::desktop_stop_direct_message_events_stream,
            social::direct_message_typing::desktop_set_direct_message_typing,
            social::direct_message_typing::desktop_start_direct_message_typing_stream,
            social::direct_message_typing::desktop_stop_direct_message_typing_stream,
            room_invites::desktop_create_invite,
            room_invites::desktop_join_invite,
            room_invite_management::desktop_list_active_room_invites,
            room_invite_management::desktop_revoke_room_invite,
            room_metadata::desktop_update_room_metadata,
            room_media_picks::desktop_get_room_media_picks,
            room_media_picks::desktop_set_room_media_picks,
            room_title_color::desktop_get_room_title_color,
            room_title_color::desktop_update_room_title_color,
            room_password::desktop_set_room_password,
            room_targeted_invitations::desktop_list_room_invitations,
            room_targeted_invitations::desktop_accept_room_invitation,
            room_targeted_invitations::desktop_decline_room_invitation,
            rooms::desktop_leave_room,
            room_members::desktop_remove_room_member,
            room_presence::desktop_room_presence,
        ])
        .build(tauri::generate_context!())
        .expect("failed to build the Watch desktop client")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                app.state::<global_push_to_talk::GlobalPushToTalk>().stop();
            }
        });
}
