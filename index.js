require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const zlib = require('zlib');
const supabase = require('./server/config/supabase');

const app = express();

// Zero-dependency Gzip Compression Middleware for faster API & asset delivery
app.use((req, res, next) => {
    const ae = (req.headers && req.headers['accept-encoding']) || '';
    if (!/\bgzip\b/i.test(ae) || typeof res.writeHead !== 'function' || req.method === 'HEAD') {
        return next();
    }

    const origWriteHead = res.writeHead.bind(res);
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    let decided = false;
    let gzip = null;
    let ended = false;

    const shouldCompress = () => {
        if (res.statusCode === 204 || res.statusCode === 304) return false;
        if (res.getHeader('content-encoding')) return false;
        const ct = String(res.getHeader('content-type') || '');
        return /^(text\/|application\/(json|javascript|xml)|image\/svg\+xml)/i.test(ct);
    };

    const prepareCompression = () => {
        if (decided) return Boolean(gzip);
        decided = true;
        if (!shouldCompress()) return false;
        res.removeHeader('content-length');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        gzip = zlib.createGzip({ level: 6 });
        gzip.on('data', (chunk) => origWrite(chunk));
        gzip.on('end', () => {
            if (!ended) {
                ended = true;
                origEnd();
            }
        });
        gzip.on('drain', () => res.emit('drain'));
        return true;
    };

    res.writeHead = (statusCode, reasonPhrase, headersObj) => {
        res.statusCode = statusCode;
        const hdrs = typeof reasonPhrase === 'object' ? reasonPhrase : headersObj;
        if (hdrs && typeof hdrs === 'object') {
            for (const [k, v] of Object.entries(hdrs)) {
                res.setHeader(k, v);
            }
        }
        prepareCompression();
        return origWriteHead(statusCode, typeof reasonPhrase === 'string' ? reasonPhrase : undefined);
    };

    res.write = (chunk, encoding, cb) => {
        if (!decided) prepareCompression();
        if (gzip) return gzip.write(chunk, encoding, cb);
        return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
        if (!decided) {
            const bufLen = chunk ? Buffer.byteLength(chunk, typeof encoding === 'string' ? encoding : 'utf8') : 0;
            if (bufLen < 512) {
                decided = true;
                return origEnd(chunk, encoding, cb);
            }
            prepareCompression();
        }
        if (gzip) {
            if (typeof encoding === 'function') {
                cb = encoding;
                encoding = undefined;
            }
            if (typeof cb === 'function') res.once('finish', cb);
            return gzip.end(chunk, encoding);
        }
        return origEnd(chunk, encoding, cb);
    };

    next();
});

// Middleware
app.use(express.json());
app.use(cors());

// Serve static files from the 'public' directory with smart HTTP caching
app.use(express.static(path.join(__dirname, 'public'), {
    etag: true,
    maxAge: '1d',
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        } else if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        }
    }
}));

// Database Connection Check
supabase.from('products').select('id').limit(1)
    .then(({ error }) => {
        if (error) {
            console.error('Database connection error:', error.message);
        } else {
            console.log(`Server PID: ${process.pid}`);
            const mode = (supabase.isLocal && supabase.isLocal()) ? 'Local JSON Store (server/data/store.json)' : 'Supabase';
            console.log(`Database connected successfully [${mode}].`);
        }
    })
    .catch(err => console.log(err));

// Routes
app.use('/api/auth', require('./server/routes/auth'));
app.use('/api/products', require('./server/routes/products'));
app.use('/api/orders', require('./server/routes/orders'));
app.use('/api/cart', require('./server/routes/cart'));

// Serve index.html for root
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        const fallbackPort = Number(PORT) + 1;
        console.warn(`Port ${PORT} in use, switching to port ${fallbackPort}...`);
        app.listen(fallbackPort, () => console.log(`Server running at http://localhost:${fallbackPort}`));
    } else {
        console.error('Server startup error:', err);
    }
});

module.exports = { app, server };
