import { invoke } from '@tauri-apps/api/core';
import {
  readRoomMessageReportRequest, readRoomMessageReportResponse,
  type RoomMessageReportRequest, type RoomMessageReportResponse,
} from '../../../packages/contracts/room-message-reports';
import {
  readRoomMessageReportDecision, readRoomMessageReportReviewPage, readRoomMessageReportReviewResult,
  type RoomMessageReportDecision, type RoomMessageReportReviewPage, type RoomMessageReportReviewResult,
} from '../../../packages/contracts/room-message-report-review';
import {
  readEscalationNote, readEscalationResult, type ReportEscalationResult,
} from '../../../packages/contracts/room-report-escalations';

function unexpected(): Error {
  return new Error('The room reporting service returned an unexpected response.');
}

export async function submitDesktopRoomMessageReport(
  roomId: string, messageId: string, input: RoomMessageReportRequest,
): Promise<RoomMessageReportResponse> {
  const request = readRoomMessageReportRequest(input);
  if (!request) throw new Error('Choose a valid reason and provide at most 500 bytes of plain text.');
  const response = readRoomMessageReportResponse(await invoke<unknown>('desktop_submit_room_message_report', {
    roomId, messageId, ...request,
  }));
  if (!response) throw unexpected();
  return response;
}

export async function listDesktopRoomMessageReports(
  roomId: string, cursor: string | null = null,
): Promise<RoomMessageReportReviewPage> {
  const response = readRoomMessageReportReviewPage(await invoke<unknown>('desktop_list_room_message_reports', { roomId, cursor }));
  if (!response || (response.nextCursor !== null && response.nextCursor === cursor)) throw unexpected();
  return response;
}

export async function reviewDesktopRoomMessageReport(
  roomId: string, reportId: string, status: RoomMessageReportDecision,
): Promise<RoomMessageReportReviewResult> {
  if (!readRoomMessageReportDecision({ status })) throw new Error('Choose a valid review decision.');
  const response = readRoomMessageReportReviewResult(await invoke<unknown>('desktop_review_room_message_report', {
    roomId, reportId, status,
  }));
  if (!response || response.id.toLowerCase() !== reportId.toLowerCase() || response.status !== status) throw unexpected();
  return response;
}

export async function escalateDesktopRoomMessageReport(
  roomId: string, reportId: string, rawNote: string,
): Promise<ReportEscalationResult> {
  const note = readEscalationNote({ note: rawNote });
  if (!note) throw new Error('Enter an escalation note of at most 500 bytes.');
  const response = readEscalationResult(await invoke<unknown>('desktop_escalate_room_message_report', { roomId, reportId, note }));
  if (!response || response.reportId.toLowerCase() !== reportId.toLowerCase()) throw unexpected();
  return response;
}
