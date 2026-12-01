use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Manager,
};

const ICON_SIZE: u32 = 32;
const ICON_ACCENT: [u8; 4] = [34, 166, 153, 255];
const ICON_FOREGROUND: [u8; 4] = [255, 255, 255, 255];

pub(crate) fn install(app: &mut App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show Watch", true, None::<&str>)?;
    let hide = MenuItem::with_id(app, "hide", "Hide Watch", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Watch", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &hide, &separator, &quit])?;

    TrayIconBuilder::new()
        .icon(create_icon())
        .tooltip("Watch")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "hide" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(())
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn create_icon() -> tauri::image::Image<'static> {
    let mut pixels = vec![0; (ICON_SIZE * ICON_SIZE * 4) as usize];
    let segments = [
        (7.0, 7.0, 11.5, 24.0),
        (11.5, 24.0, 16.0, 15.0),
        (16.0, 15.0, 20.5, 24.0),
        (20.5, 24.0, 25.0, 7.0),
    ];

    for y in 0..ICON_SIZE {
        for x in 0..ICON_SIZE {
            let background = (x >= 3 && x < ICON_SIZE - 3 && y >= 3 && y < ICON_SIZE - 3)
                || (x >= 5 && x < ICON_SIZE - 5 && y >= 1 && y < ICON_SIZE - 1)
                || (x >= 1 && x < ICON_SIZE - 1 && y >= 5 && y < ICON_SIZE - 5);
            if !background {
                continue;
            }

            let on_mark = segments.iter().any(|&(x1, y1, x2, y2)| {
                distance_to_segment(x as f64 + 0.5, y as f64 + 0.5, x1, y1, x2, y2) <= 1.25
            });
            let color = if on_mark {
                ICON_FOREGROUND
            } else {
                ICON_ACCENT
            };
            let offset = ((y * ICON_SIZE + x) * 4) as usize;
            pixels[offset..offset + 4].copy_from_slice(&color);
        }
    }

    tauri::image::Image::new_owned(pixels, ICON_SIZE, ICON_SIZE)
}

fn distance_to_segment(px: f64, py: f64, x1: f64, y1: f64, x2: f64, y2: f64) -> f64 {
    let dx = x2 - x1;
    let dy = y2 - y1;
    let length_squared = dx * dx + dy * dy;
    let progress = (((px - x1) * dx + (py - y1) * dy) / length_squared).clamp(0.0, 1.0);
    let nearest_x = x1 + progress * dx;
    let nearest_y = y1 + progress * dy;
    ((px - nearest_x).powi(2) + (py - nearest_y).powi(2)).sqrt()
}
