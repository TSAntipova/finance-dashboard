import { demoReports } from './demo-reports.js?v=2';

export function createPageServer(signal) {
  function withHandlers(success, failure) {
    function run(functionName, parameters) {
      if (signal.aborted) return;
      Promise.resolve().then(() => demoReports[functionName](...parameters)).then(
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
