import { invoke } from '@tauri-apps/api/core'

export async function listScreenshots() {
  return (await invoke('list_screenshots')) ?? []
}

export async function deleteScreenshot(path) {
  return invoke('delete_screenshot', { path: String(path || '') })
}
