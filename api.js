export async function runScript({ deploymentId, accessToken, functionName, parameters, signal }) {
  const endpoint = 'https://script.googleapis.com/v1/scripts/' + encodeURIComponent(deploymentId) + ':run';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ function: functionName, parameters }),
    signal
  });
  const operation = await response.json().catch(() => ({}));
  if (!response.ok || operation.error || !operation.response || !('result' in operation.response)) {
    const message = operation.error?.details?.[0]?.errorMessage || operation.error?.message;
    const error = new Error(message || 'Не удалось получить ответ Google Apps Script.');
    error.authExpired = response.status === 401;
    throw error;
  }
  return operation.response.result;
}

export function createPageServer(invoke, signal) {
  function withHandlers(success, failure) {
    function run(functionName, parameters) {
      if (signal.aborted) return;
      invoke(functionName, parameters).then(
        result => { if (!signal.aborted) success(result); },
        error => { if (!signal.aborted) failure(error); }
      );
    }
    return {
      withFailureHandler: handler => withHandlers(success, handler),
      dashboardLoadData: (...parameters) => run('dashboardLoadData', parameters),
      cashLoadData: (...parameters) => run('cashLoadData', parameters),
      capitalLoadData: (...parameters) => run('capitalLoadData', parameters),
      profitLoadData: (...parameters) => run('profitLoadData', parameters)
    };
  }

  return { withSuccessHandler: handler => withHandlers(handler, () => {}) };
}
