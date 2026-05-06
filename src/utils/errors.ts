export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable = false,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ProviderError extends AppError {
  constructor(message: string, retryable = true, cause?: unknown) {
    super(message, "PROVIDER_ERROR", retryable, cause);
  }
}

export class BrowserError extends AppError {
  constructor(message: string, retryable = true, cause?: unknown) {
    super(message, "BROWSER_ERROR", retryable, cause);
  }
}

export class StorageError extends AppError {
  constructor(message: string, retryable = true, cause?: unknown) {
    super(message, "STORAGE_ERROR", retryable, cause);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, "VALIDATION_ERROR", false, cause);
  }
}
