use crate::models::*;
use anyhow::Result;

#[cfg(target_os = "windows")]
use std::ffi::OsStr;
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
#[cfg(target_os = "windows")]
use windows::core::PCWSTR;
#[cfg(target_os = "windows")]
use windows::Win32::Storage::FileSystem::*;

pub fn get_drives() -> Result<Vec<Drive>> {
    #[cfg(target_os = "windows")]
    {
        let mut drives = Vec::new();

        unsafe {
            let mut buffer = [0u16; 26 * 4];
            let length = GetLogicalDriveStringsW(Some(&mut buffer));

            if length == 0 {
                return Ok(drives);
            }

            let drive_strings = String::from_utf16_lossy(&buffer[..length as usize]);
            let drive_letters: Vec<&str> = drive_strings
                .split('\0')
                .filter(|s| !s.is_empty())
                .collect();

            for drive_str in drive_letters {
                if drive_str.len() >= 2 {
                    let letter = drive_str.chars().next().unwrap().to_uppercase().to_string();
                    if let Ok(drive) = get_drive_info(&letter) {
                        drives.push(drive);
                    }
                }
            }
        }

        Ok(drives)
    }

    #[cfg(not(target_os = "windows"))]
    {
        // Linux: drive letters are a Windows concept; report no drives.
        Ok(Vec::new())
    }
}

#[cfg(target_os = "windows")]
pub fn get_drive_info(letter: &str) -> Result<Drive> {
    let root_path = format!("{}:\\", letter);
    let root_wide: Vec<u16> = OsStr::new(&root_path)
        .encode_wide()
        .chain(Some(0))
        .collect();

    let mut total_bytes = 0u64;
    let mut free_bytes = 0u64;
    let mut free_bytes_available = 0u64;

    let has_space = unsafe {
        GetDiskFreeSpaceExW(
            PCWSTR(root_wide.as_ptr()),
            Some(&mut free_bytes_available),
            Some(&mut total_bytes),
            Some(&mut free_bytes),
        )
    }
    .is_ok();

    let drive_type = unsafe { GetDriveTypeW(PCWSTR(root_wide.as_ptr())) };

    let drive_type_enum = match drive_type {
        3 => DriveType::Fixed,     // DRIVE_FIXED
        2 => DriveType::Removable, // DRIVE_REMOVABLE
        4 => DriveType::Network,   // DRIVE_REMOTE
        5 => DriveType::CdRom,     // DRIVE_CDROM
        _ => DriveType::Unknown,
    };

    let mut volume_name = [0u16; 260];
    let mut filesystem_name = [0u16; 260];
    let mut serial_number = 0u32;
    let mut max_component_length = 0u32;
    let mut filesystem_flags = 0u32;

    let has_volume_info = unsafe {
        GetVolumeInformationW(
            PCWSTR(root_wide.as_ptr()),
            Some(&mut volume_name),
            Some(&mut serial_number),
            Some(&mut max_component_length),
            Some(&mut filesystem_flags),
            Some(&mut filesystem_name),
        )
    }
    .is_ok();

    let label = if has_volume_info {
        String::from_utf16_lossy(&volume_name)
            .trim_end_matches('\0')
            .to_string()
    } else {
        String::new()
    };

    let filesystem = if has_volume_info {
        String::from_utf16_lossy(&filesystem_name)
            .trim_end_matches('\0')
            .to_string()
    } else {
        String::new()
    };

    let used_space = if total_bytes > free_bytes {
        total_bytes - free_bytes
    } else {
        0
    };

    let is_accessible = has_space && total_bytes > 0;

    let is_system_drive = is_system_drive(&letter);

    Ok(Drive {
        letter: letter.to_string(),
        label,
        filesystem,
        total_space: total_bytes,
        used_space,
        free_space: free_bytes,
        drive_type: drive_type_enum,
        is_accessible,
        is_system_drive,
    })
}

#[cfg(not(target_os = "windows"))]
pub fn get_drive_info(_letter: &str) -> Result<Drive> {
    Err(anyhow::anyhow!(
        "drive letters are not applicable on this platform"
    ))
}

pub fn refresh_drive(letter: &str) -> Result<Drive> {
    get_drive_info(letter)
}

pub fn get_drive_letter_from_path(path: &str) -> Option<String> {
    let path = std::path::Path::new(path);
    let components: Vec<_> = path.components().collect();

    if let Some(std::path::Component::Prefix(prefix)) = components.first() {
        let prefix_str = prefix.as_os_str().to_string_lossy();
        if prefix_str.len() >= 2 {
            return Some(
                prefix_str
                    .chars()
                    .next()
                    .unwrap()
                    .to_uppercase()
                    .to_string(),
            );
        }
    }

    None
}

fn is_system_drive(letter: &str) -> bool {
    if let Ok(system_drive) = std::env::var("SystemDrive") {
        system_drive.to_uppercase() == format!("{}:", letter.to_uppercase())
    } else {
        false
    }
}
