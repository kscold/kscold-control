import axios, { type AxiosResponse } from 'axios';
import { api } from '@/shared/api/client';
import { BaseApiService } from '@/shared/api/base.service';
import type {
  RepositoryProject,
  FileTreeNode,
  UploadResult,
  CreateProjectInput,
  ClientFile,
  FileContentResult,
  VersionedFileContentResult,
  CreateUploadSessionInput,
  RepositoryUploadSession,
  UploadSessionBatchResult,
  UploadSessionContentResult,
  FinalizeUploadSessionResult,
  ProjectVersion,
  RepositoryUploadLimits,
} from '../model/project.types';

const REPOSITORY_UPLOAD_INTEGRITY_ERROR_CODE =
  'REPOSITORY_UPLOAD_INTEGRITY_MISMATCH';

export class RepositoryUploadIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepositoryUploadIntegrityError';
  }
}

export function isRepositoryUploadIntegrityError(
  error: unknown,
): error is RepositoryUploadIntegrityError {
  return error instanceof RepositoryUploadIntegrityError;
}

/**
 * Repository API Service — 소스 저장소 관리
 */
export class RepositoryService extends BaseApiService {
  private readonly basePath = '/repository';

  async getUploadLimits(): Promise<RepositoryUploadLimits> {
    try {
      const { data } = await this.readUploadMetadata<RepositoryUploadLimits>(
        `${this.basePath}/upload-limits`,
      );
      return data;
    } catch (error) {
      this.handleError(
        error,
        '서버 업로드 제한을 확인하지 못했습니다. 다시 시도해주세요.',
      );
    }
  }

  async listProjects(signal?: AbortSignal): Promise<RepositoryProject[]> {
    try {
      const { data } = await api.get<{ items: RepositoryProject[] }>(
        `${this.basePath}/projects`,
        { signal },
      );
      return data.items;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('RepositoryService', 'listProjects', error);
      this.handleError(error, '저장소 목록 조회 실패');
    }
  }

  async createProject(input: CreateProjectInput): Promise<RepositoryProject> {
    try {
      const { data } = await api.post<RepositoryProject>(
        `${this.basePath}/projects`,
        input,
      );
      return data;
    } catch (error) {
      this.logError('RepositoryService', 'createProject', error);
      this.handleError(error, '프로젝트 생성 실패');
    }
  }

  async deleteProject(id: string): Promise<void> {
    try {
      await api.delete(`${this.basePath}/projects/${id}`);
    } catch (error) {
      this.logError('RepositoryService', 'deleteProject', error);
      this.handleError(error, '프로젝트 삭제 실패');
    }
  }

  async uploadFiles(
    projectId: string,
    files: ClientFile[],
    options: { replace: boolean; onProgress?: (percent: number) => void },
  ): Promise<UploadResult> {
    try {
      const formData = new FormData();
      const relativePaths: string[] = [];

      // 전송 직전 메모리로 스냅샷 — 업로드 중 파일이 바뀌어도
      // ERR_UPLOAD_FILE_CHANGED 없이 전송된다. (uploadSessionBatch와 동일)
      for (const cf of files) {
        const snapshot = await cf.file.arrayBuffer();
        formData.append('files', new Blob([snapshot]), cf.file.name);
        relativePaths.push(cf.relativePath);
      }
      formData.append('relativePaths', JSON.stringify(relativePaths));

      const { data } = await api.post<UploadResult>(
        `${this.basePath}/projects/${projectId}/upload?replace=${options.replace}`,
        formData,
        {
          onUploadProgress: (e) => {
            if (!options.onProgress) {
              return;
            }

            const ratio =
              typeof e.progress === 'number'
                ? e.progress
                : e.total
                  ? e.loaded / e.total
                  : null;

            if (ratio !== null) {
              options.onProgress(Math.round(ratio * 100));
            }
          },
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
        },
      );
      return data;
    } catch (error) {
      this.logError('RepositoryService', 'uploadFiles', error);
      this.handleError(error, '업로드 실패');
    }
  }

  async createUploadSession(
    projectId: string,
    input: CreateUploadSessionInput,
  ): Promise<RepositoryUploadSession> {
    try {
      const { data } = await api.post<RepositoryUploadSession>(
        `${this.basePath}/projects/${projectId}/upload-sessions`,
        input,
        { params: { summary: true }, timeout: 60_000 },
      );
      return data;
    } catch (error) {
      this.logError('RepositoryService', 'createUploadSession', error);
      this.handleError(error, '업로드 세션 생성 실패');
    }
  }

  async getLatestUploadSession(
    projectId: string,
  ): Promise<RepositoryUploadSession | null> {
    try {
      const { data } = await this.readUploadMetadata<{
        item: RepositoryUploadSession | null;
      }>(`${this.basePath}/projects/${projectId}/upload-sessions/latest`, {
        summary: true,
      });
      return data.item ?? null;
    } catch (error) {
      this.logError('RepositoryService', 'getLatestUploadSession', error);
      this.handleError(error, '업로드 세션 조회 실패');
    }
  }

  async getUploadSession(
    projectId: string,
    sessionId: string,
  ): Promise<RepositoryUploadSession | null> {
    try {
      const { data } = await this.readUploadMetadata<{
        item: RepositoryUploadSession | null;
      }>(
        `${this.basePath}/projects/${projectId}/upload-sessions/${sessionId}`,
        { summary: true },
      );
      return data.item ?? null;
    } catch (error) {
      this.logError('RepositoryService', 'getUploadSession', error);
      this.handleError(error, '업로드 세션 상태 조회 실패');
    }
  }

  private async readUploadMetadata<T>(
    url: string,
    params?: { summary: boolean },
  ): Promise<AxiosResponse<T>> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await api.get<T>(url, { params, timeout: 15_000 });
      } catch (error) {
        // Only read-only upload metadata is retried here, never session creation.
        if (!this.isRetryableError(error) || attempt >= 3) throw error;
        await this.delay(1000 * 2 ** (attempt - 1));
      }
    }
  }

  async uploadSessionBatch(
    projectId: string,
    sessionId: string,
    batchIndex: number,
    files: ClientFile[],
    options?: { onProgress?: (percent: number) => void; chunkBytes?: number },
  ): Promise<UploadSessionBatchResult> {
    // 서버 정책의 조각 크기보다 큰 파일은 혼자 한 배치로 계획되어 있다. 조각으로 나눠 보낸다
    const single = files.length === 1 ? files[0] : null;
    if (
      single &&
      options?.chunkBytes &&
      single.file.size > options.chunkBytes
    ) {
      return this.uploadSessionBatchContent(
        projectId,
        sessionId,
        batchIndex,
        single,
        options.chunkBytes,
        options.onProgress,
      );
    }
    const url = `${this.basePath}/projects/${projectId}/upload-sessions/${sessionId}/batches/${batchIndex}`;
    // 대형 프로젝트는 배치 수십 개를 순차 전송한다. 한 배치가 일시적 네트워크
    // 단절/타임아웃으로 실패해도 전체 업로드가 멈추지 않도록 배치 단위로 재시도한다.
    // 배치 전송은 멱등이다(같은 파일 재기록, replace 는 서버에서 1회만 적용).
    const maxAttempts = 4;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      // FormData/파일 스트림은 한 번 전송되면 재사용이 불안정하므로 시도마다 새로 만든다.
      const formData = new FormData();
      const relativePaths: string[] = [];

      // 선택 단계에서 원본 파일을 메모리 File로 고정했다. 여기서 다시 Blob으로
      // 감싸면 재시도 중 로컬 파일이 바뀌어도 manifest와 같은 바이트만 전송된다.
      for (const cf of files) {
        const snapshot = await cf.file.arrayBuffer();
        formData.append('files', new Blob([snapshot]), cf.file.name);
        relativePaths.push(cf.relativePath);
      }
      formData.append('relativePaths', JSON.stringify(relativePaths));

      try {
        const { data } = await api.post<UploadSessionBatchResult>(
          url,
          formData,
          {
            // Content-Type 수동 설정 금지 — 브라우저가 boundary 포함한 multipart/form-data 자동 설정
            // 배치 1건당 2분 타임아웃 — 멈춘 연결을 빨리 실패 처리해 재시도로 넘긴다.
            timeout: 120_000,
            params: { summary: true },
            onUploadProgress: (e) => {
              if (!options?.onProgress) {
                return;
              }

              const ratio =
                typeof e.progress === 'number'
                  ? e.progress
                  : e.total
                    ? e.loaded / e.total
                    : null;

              if (ratio !== null) {
                options.onProgress(Math.round(ratio * 100));
              }
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
          },
        );

        return data;
      } catch (error) {
        lastError = error;
        this.logError(
          'RepositoryService',
          `uploadSessionBatch(batch ${batchIndex}, attempt ${attempt}/${maxAttempts})`,
          error,
        );

        // 재시도 불가한 오류(4xx 등)이거나 마지막 시도면 즉시 중단한다.
        if (!this.isRetryableError(error) || attempt === maxAttempts) {
          break;
        }

        // 지수 백오프 + 지터: 약 1s → 2s → 4s. 진행률을 0으로 되돌려 재시도 중임을 표시.
        options?.onProgress?.(0);
        const backoffMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
        const jitter = Math.floor(Math.random() * 400);
        await this.delay(backoffMs + jitter);
      }
    }

    this.throwUploadSessionError(lastError, '업로드 배치 전송 실패');
  }

  async finalizeUploadSession(
    projectId: string,
    sessionId: string,
  ): Promise<FinalizeUploadSessionResult> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const { data } = await api.post<FinalizeUploadSessionResult>(
          `${this.basePath}/projects/${projectId}/upload-sessions/${sessionId}/finalize`,
          undefined,
          { params: { summary: true }, timeout: 120_000 },
        );
        return data;
      } catch (error) {
        if (!this.isRetryableError(error) || attempt === 3) {
          this.logError('RepositoryService', 'finalizeUploadSession', error);
          this.throwUploadSessionError(error, '업로드 최종 반영 실패');
        }
        // Finalization is idempotent: retry the same receipt, never a new session.
        await this.delay(1000 * 2 ** (attempt - 1));
      }
    }
    throw new Error('업로드 최종 반영 실패');
  }

  /**
   * 큰 파일 하나를 chunkBytes 조각으로 이어 보낸다. 서버가 받은 위치(receivedBytes)를 기준으로 보내므로
   * 응답을 놓치거나 연결이 끊겨도 처음부터 다시 보내지 않고 받은 데까지 이어서 보낸다.
   */
  private async uploadSessionBatchContent(
    projectId: string,
    sessionId: string,
    batchIndex: number,
    clientFile: ClientFile,
    chunkBytes: number,
    onProgress?: (percent: number) => void,
  ): Promise<UploadSessionContentResult> {
    const url = `${this.basePath}/projects/${projectId}/upload-sessions/${sessionId}/batches/${batchIndex}/content`;
    const total = clientFile.file.size;
    const maxAttempts = 4;
    let offset = 0;
    let failures = 0;

    for (;;) {
      const start = offset;
      const end = Math.min(start + chunkBytes, total);
      try {
        const { data } = await api.put<UploadSessionContentResult>(
          url,
          clientFile.file.slice(start, end),
          {
            headers: { 'Content-Type': 'application/octet-stream' },
            params: { offset: start, summary: true },
            // 조각 1건당 2분 — 멈춘 연결을 빨리 실패 처리해 같은 위치부터 다시 보낸다
            timeout: 120_000,
            onUploadProgress: (event) => {
              const sent = Math.min(event.loaded ?? 0, end - start);
              onProgress?.(Math.round(((start + sent) / total) * 100));
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
          },
        );
        failures = 0;
        if (data.completed) return data;
        offset = data.receivedBytes;
      } catch (error) {
        // 서버가 이미 받은 위치가 다르면(앞 조각 응답 유실 등) 그 위치부터 이어서 보낸다
        const received = this.receivedBytesFromConflict(error);
        if (received !== null) {
          offset = received;
          continue;
        }
        failures += 1;
        this.logError(
          'RepositoryService',
          `uploadSessionBatchContent(batch ${batchIndex}, offset ${start}, attempt ${failures}/${maxAttempts})`,
          error,
        );
        if (!this.isRetryableError(error) || failures >= maxAttempts) {
          this.throwUploadSessionError(error, '큰 파일 조각 전송 실패');
        }
        const backoffMs = Math.min(1000 * 2 ** (failures - 1), 8000);
        await this.delay(backoffMs + Math.floor(Math.random() * 400));
      }
    }
  }

  private receivedBytesFromConflict(error: unknown): number | null {
    if (!axios.isAxiosError(error) || error.response?.status !== 409) {
      return null;
    }
    const received = (error.response.data as { receivedBytes?: unknown })
      ?.receivedBytes;
    return typeof received === 'number' && Number.isSafeInteger(received)
      ? received
      : null;
  }

  private throwUploadSessionError(
    error: unknown,
    defaultMessage: string,
  ): never {
    if (axios.isAxiosError(error)) {
      const response = error.response?.data as
        { code?: unknown; message?: unknown } | undefined;
      if (response?.code === REPOSITORY_UPLOAD_INTEGRITY_ERROR_CODE) {
        throw new RepositoryUploadIntegrityError(
          this.getErrorMessage(error) || defaultMessage,
        );
      }
    }

    this.handleError(error, defaultMessage);
  }

  /** 일시적 전송 오류(네트워크 단절·타임아웃·5xx)만 재시도 대상으로 본다. 4xx 는 재시도 무의미. */
  private isRetryableError(error: unknown): boolean {
    if (axios.isAxiosError(error)) {
      // 응답이 없으면 네트워크 단절/타임아웃(ECONNABORTED 등) → 재시도
      if (!error.response) {
        return true;
      }
      const status = error.response.status;
      return (
        status === 408 || status === 425 || status === 429 || status >= 500
      );
    }
    // Axios 외 예외(코드 버그 등)는 재시도하지 않는다.
    return false;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async getTree(
    projectId: string,
    signal?: AbortSignal,
  ): Promise<FileTreeNode> {
    try {
      const { data } = await api.get<FileTreeNode>(
        `${this.basePath}/projects/${projectId}/tree`,
        { signal },
      );
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('RepositoryService', 'getTree', error);
      this.handleError(error, '파일 트리 조회 실패');
    }
  }

  async readFile(
    projectId: string,
    path: string,
    signal?: AbortSignal,
  ): Promise<FileContentResult> {
    try {
      const { data } = await api.get<FileContentResult>(
        `${this.basePath}/projects/${projectId}/file`,
        { signal, params: { path } },
      );
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('RepositoryService', 'readFile', error);
      this.handleError(error, '파일 내용 조회 실패');
    }
  }

  async readFileAtVersion(
    projectId: string,
    path: string,
    versionId: string,
    signal?: AbortSignal,
  ): Promise<VersionedFileContentResult> {
    try {
      const { data } = await api.get<VersionedFileContentResult>(
        `${this.basePath}/projects/${projectId}/file-at-version`,
        { signal, params: { path, versionId } },
      );
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('RepositoryService', 'readFileAtVersion', error);
      this.handleError(error, '이전 버전 파일 조회 실패');
    }
  }

  async listVersions(
    projectId: string,
    signal?: AbortSignal,
  ): Promise<ProjectVersion[]> {
    try {
      const { data } = await api.get<{ items: ProjectVersion[] }>(
        `${this.basePath}/projects/${projectId}/versions`,
        { signal },
      );
      return data.items;
    } catch (error) {
      if (signal?.aborted) throw error;
      this.logError('RepositoryService', 'listVersions', error);
      this.handleError(error, '버전 목록 조회 실패');
    }
  }

  async restoreVersion(
    projectId: string,
    versionId: string,
  ): Promise<RepositoryProject> {
    try {
      const { data } = await api.post<RepositoryProject>(
        `${this.basePath}/projects/${projectId}/versions/${encodeURIComponent(versionId)}/restore`,
      );
      return data;
    } catch (error) {
      this.logError('RepositoryService', 'restoreVersion', error);
      this.handleError(error, '이전 버전 복원 실패');
    }
  }

  async cleanupVersions(projectId: string): Promise<{ deleted: number }> {
    try {
      const { data } = await api.delete<{ deleted: number }>(
        `${this.basePath}/projects/${projectId}/versions/cleanup`,
      );
      return data;
    } catch (error) {
      this.logError('RepositoryService', 'cleanupVersions', error);
      this.handleError(error, '이전 버전 삭제 실패');
    }
  }

  async downloadArchive(projectId: string, filename?: string): Promise<void> {
    try {
      const { data, headers } = await api.get<Blob>(
        `${this.basePath}/projects/${projectId}/download`,
        { responseType: 'blob' },
      );

      // 프록시가 오류 페이지를 200으로 응답해도 압축 파일로 저장하지 않는다.
      const signature = new Uint8Array(await data.slice(0, 3).arrayBuffer());
      if (
        signature[0] !== 0x1f ||
        signature[1] !== 0x8b ||
        signature[2] !== 8
      ) {
        throw new Error('압축 파일을 받지 못했습니다.');
      }
      const disposition = headers['content-disposition'];
      let name = filename ?? 'archive.tar.gz';
      if (typeof disposition === 'string') {
        const match = /filename="?([^"]+)"?/.exec(disposition);
        if (match) name = match[1];
      }

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      this.logError('RepositoryService', 'downloadArchive', error);
      this.handleError(error, '다운로드 실패');
    }
  }
}

export const repositoryService = new RepositoryService();
