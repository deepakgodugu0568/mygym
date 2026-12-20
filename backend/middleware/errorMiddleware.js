function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.statusCode = 404;
  next(error);
}

function errorHandler(error, _req, res, _next) {
  if (res.headersSent) return _next(error);
  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || 'Internal server error';

  if (error.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid ID format';
  } else if (error.code === 11000) {
    statusCode = 409;
    const field = Object.keys(error.keyPattern || {})[0];
    message = field ? `${field} already exists` : 'A record with these values already exists';
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(error.errors).map((item) => item.message).join(', ');
  } else if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
  } else if (error.code === 'ENOENT') {
    statusCode = 404;
    message = 'Requested file was not found';
  } else if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, 'body')) {
    statusCode = 400;
    message = 'Malformed JSON request body';
  }

  const exposeMessage = statusCode < 500 || error.isOperational === true;
  if (statusCode >= 500) console.error(error);
  res.status(statusCode).json({
    success: false,
    message: exposeMessage ? message : 'Internal server error'
  });
}

module.exports = { notFound, errorHandler };