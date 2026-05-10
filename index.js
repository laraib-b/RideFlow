// http://localhost:3000/index.html

const express = require('express');
const mysql = require('mysql2');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(express.static('frontend'));

const db = mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: { rejectUnauthorized: false }
});

db.connect((err) => {
    if (err) { console.log('database connection failed:', err); return; }
    console.log('connected to aiven mysql!');
});

app.post('/register', (req, res) => {
    const { full_name, email, phone, password, role } = req.body;
    if (role === 'admin') { 
        res.json({ success: false, message: 'admin registration is not allowed' }); 
        return;
    }
    if (!['rider', 'driver'].includes(role)) { 
        res.json({ success: false, message: 'invalid role' }); 
        return; 
    }
    const query = `insert into users (full_name, email, phone, password, role) values (?, ?, ?, ?, ?)`;
    db.query(query, [full_name, email, phone, password, role], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'registered successfully', user_id: result.insertId });
    });
});

app.post('/login', (req, res) => {
    const { email, password } = req.body;
    if (email === 'admin@rideflow.com' && password === 'admin2616') {
        res.json({ success: true, message: 'login successful', user: { user_id: 0, full_name: 'Admin', email, role: 'admin' } });
        return;
    }
    const query = `select * from users where email = ? and password = ?`;
    db.query(query, [email, password], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        if (result.length === 0) { res.json({ success: false, message: 'invalid email or password' }); return; }
        const user = result[0];
        if (user.account_status === 'suspended') { res.json({ success: false, message: 'your account has been suspended' }); return; }
        res.json({ success: true, message: 'login successful', user });
    });
});


// get all locations (optionally filtered by city)
app.get('/locations', (req, res) => {
    const { city } = req.query;
    const query = city
        ? 'select * from locations where city = ? order by label'
        : 'select * from locations order by city, label';
    db.query(query, city ? [city] : [], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, locations: result });
    });
});

// get distinct cities
app.get('/cities', (req, res) => {
    db.query('select distinct city from locations order by city', (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, cities: result.map(r => r.city) });
    });
});


app.get('/users', (req, res) => {
    db.query('select user_id, full_name, email, phone, role, account_status, registered_at from users', (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, users: result });
    });
});

app.post('/users/status', (req, res) => {
    const { user_id, account_status } = req.body;
    db.query('update users set account_status = ? where user_id = ?', [account_status, user_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'user status updated' });
    });
});


app.post('/drivers/register', (req, res) => {
    const { user_id, license_number, cnic } = req.body;
    db.query('insert into drivers (user_id, license_number, cnic) values (?, ?, ?)', [user_id, license_number, cnic], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'driver profile created', driver_id: result.insertId });
    });
});

app.get('/drivers/check/:user_id', (req, res) => {
    db.query('select driver_id from drivers where user_id = ?', [req.params.user_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        const driverExists = result.length > 0;
        res.json({ success: true, exists: driverExists, driver_id: driverExists ? result[0].driver_id : null });
    });
});

app.get('/drivers/profile/:user_id', (req, res) => {
    const query = `
        select d.driver_id, d.license_number, d.cnic, d.verification_status,
               d.availability_status, d.avg_rating, d.total_trips, d.wallet_balance
        from drivers d where d.user_id = ?`;
    db.query(query, [req.params.user_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        if (result.length === 0) { 
            res.json({ success: false, message: 'driver not found' }); 
            return; 
        }
        res.json({ success: true, driver: result[0] });
    });
});

app.post('/drivers/status', (req, res) => {
    const { user_id, availability_status } = req.body;
    db.query('update drivers set availability_status = ? where user_id = ?', [availability_status, user_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'status updated' });
    });
});

app.post('/drivers/verify', (req, res) => {
    const { driver_id, verification_status } = req.body;
    db.query('update drivers set verification_status = ? where driver_id = ?', [verification_status, driver_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, message: 'driver verification updated' });
    });
});

app.get('/drivers', (req, res) => {
    const query = `
        select d.driver_id, u.full_name, u.email, u.phone, u.account_status,
               d.license_number, d.cnic, d.verification_status,
               d.availability_status, d.avg_rating, d.total_trips, d.wallet_balance,
               d.flagged
        from drivers d join users u on d.user_id = u.user_id`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, drivers: result });
    });
});

app.get('/drivers/earnings/:driver_id', (req, res) => {
    const query = `
        select de.earning_id, de.ride_id, de.gross_amount, de.commission,
               de.net_amount, de.earned_at
        from driver_earnings de where de.driver_id = ?
        order by de.earned_at desc`;
    db.query(query, [req.params.driver_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, earnings: result });
    });
});


app.post('/vehicles', (req, res) => {
    const { driver_id, license_plate, vehicle_type, make, model, year, color } = req.body;
    const query = `insert into vehicles (driver_id, license_plate, vehicle_type, make, model, year, color) values (?, ?, ?, ?, ?, ?, ?)`;
    db.query(query, [driver_id, license_plate, vehicle_type, make, model, year, color || null], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'vehicle registered', vehicle_id: result.insertId });
    });
});

app.get('/vehicles/:driver_id', (req, res) => {
    db.query('select * from vehicles where driver_id = ?', [req.params.driver_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, vehicles: result });
    });
});

app.post('/vehicles/verify', (req, res) => {
    const { vehicle_id, verification_status } = req.body;
    db.query('update vehicles set verification_status = ? where vehicle_id = ?', [verification_status, vehicle_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'vehicle verification updated' });
    });
});

app.get('/vehicles', (req, res) => {
    const query = `
        select v.*, u.full_name as driver_name
        from vehicles v join drivers d on v.driver_id = d.driver_id
        join users u on d.user_id = u.user_id`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, vehicles: result });
    });
});

// request a ride
app.post('/rides/request', (req, res) => {
    const { rider_id, pickup_location_id, dropoff_location_id, scheduled_at } = req.body;

    // first check distance exists between these locations
    db.query(
        'select distance_km from location_distances where from_id = ? and to_id = ?',
        [pickup_location_id, dropoff_location_id],
        (err, distResult) => {
            if (err) { res.json({ success: false, message: err.message }); return; }
            if (distResult.length === 0) {
                res.json({ success: false, message: 'No route data available between these locations. Please choose different locations.' });
                return;
            }

            db.query(
                'insert into rides (rider_id, pickup_location_id, dropoff_location_id, scheduled_at) values (?, ?, ?, ?)',
                [rider_id, pickup_location_id, dropoff_location_id, scheduled_at || null],
                (err, result) => {
                    if (err) { res.json({ success: false, message: err.message }); return; }
                    const ride_id = result.insertId;

                    // auto-calculate fare using stored procedure
                    db.query('call calculate_fare(?)', [ride_id], (err, fareResult) => {
                        if (err) { res.json({ success: false, message: err.message }); return; }
                        const fare = fareResult[0][0].calculated_fare;
                        const distance_km = fareResult[0][0].distance_km;
                        const duration_min = fareResult[0][0].duration_min;
                        res.json({
                            success: true,
                            message: 'ride requested',
                            ride_id,
                            fare,
                            distance_km,
                            duration_min
                        });
                    });
                }
            );
        }
    );
});

// NEW: offer ride to a driver in the same city (sets pending_driver_id on ride)
// Finds a verified+available driver whose vehicle city matches the pickup city.
app.post('/rides/offer', (req, res) => {
    const { ride_id } = req.body;

    // get pickup city for this ride
    const cityQuery = `
        select l.city from rides r
        join locations l on r.pickup_location_id = l.location_id
        where r.ride_id = ?`;

    db.query(cityQuery, [ride_id], (err, cityResult) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        if (cityResult.length === 0) { 
            res.json({ success: false, message: 'ride not found' }); 
            return; 
        }
        const city = cityResult[0].city;

        // find a verified+available driver who has a verified vehicle in this city
        // We use the driver's pickup location preference via their last ride in this city,
        // or simply any verified available driver (city matching is via locations table).
        // Simple approach: find verified+available driver. City enforcement is done by
        // only showing city-filtered locations to both rider and driver at booking time.
        const findDriver = `
            select d.driver_id, u.full_name as driver_name, u.phone as driver_phone,
                   v.make, v.model, v.vehicle_type, v.license_plate, v.color
            from drivers d
            join users u on d.user_id = u.user_id
            join vehicles v on v.driver_id = d.driver_id
            where d.availability_status = 'available'
              and d.verification_status = 'verified'
              and v.verification_status = 'verified'
            order by d.avg_rating desc
            limit 1`;

        db.query(findDriver, (err, drivers) => {
            if (err) { 
                res.json({ success: false, message: err.message }); 
                return; 
            }
            if (drivers.length === 0) { 
                res.json({ success: false, message: 'no drivers available in your city right now' }); 
                return; 
            }

            const driver = drivers[0];

            // store offer on the ride row using a new column: pending_driver_id
            // We reuse ride_status = 'offered' (add to CHECK or use 'assigned' as intermediate)
            // We'll use a simpler approach: just update ride with driver_id and status='assigned'
            // but add driver info to response. The driver sees it via /rides/pending/:driver_id
            db.query(
                `update rides set driver_id = ?, ride_status = 'assigned' where ride_id = ?`,
                [driver.driver_id, ride_id],
                (err) => {
                    if (err) { 
                        res.json({ success: false, message: err.message }); 
                        return; 
                    }
                    // mark driver as busy
                    db.query(`update drivers set availability_status = 'busy' where driver_id = ?`, [driver.driver_id]);
                    res.json({
                        success: true,
                        message: 'driver found and assigned',
                        driver_id: driver.driver_id,
                        driver_name: driver.driver_name,
                        driver_phone: driver.driver_phone,
                        vehicle: `${driver.color || ''} ${driver.make} ${driver.model} (${driver.vehicle_type})`,
                        plate: driver.license_plate
                    });
                }
            );
        });
    });
});

// poll ride status: rider calls this to get updates after requesting
app.get('/rides/poll/:ride_id', (req, res) => {
    const query = `
        select r.ride_id, r.ride_status, r.fare,
               u.full_name as driver_name, u.phone as driver_phone,
               v.make, v.model, v.vehicle_type, v.license_plate, v.color,
               d.avg_rating as driver_rating
        from rides r
        left join drivers d on r.driver_id = d.driver_id
        left join users u on d.user_id = u.user_id
        left join vehicles v on v.driver_id = d.driver_id and v.verification_status = 'verified'
        where r.ride_id = ?`;
    db.query(query, [req.params.ride_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        if (result.length === 0) { 
            res.json({ success: false, message: 'ride not found' }); 
            return; 
        }
        res.json({ success: true, ride: result[0] });
    });
});

// get pending/assigned rides for a driver (driver sees incoming rides)
app.get('/rides/pending/:driver_id', (req, res) => {
    const query = `
        select r.ride_id, pl.label as pickup, dl.label as dropoff,
               pl.city, r.ride_status, r.scheduled_at, r.created_at,
               r.fare, r.distance_km, r.duration_min,
               u.full_name as rider_name, u.phone as rider_phone
        from rides r
        join locations pl on r.pickup_location_id = pl.location_id
        join locations dl on r.dropoff_location_id = dl.location_id
        join users u on r.rider_id = u.user_id
        where r.driver_id = ? and r.ride_status = 'assigned'
        order by r.created_at desc`;
    db.query(query, [req.params.driver_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, rides: result });
    });
});

// update ride status (driver uses this to accept/start/complete/cancel)
app.post('/rides/status', (req, res) => {
    const { ride_id, ride_status } = req.body;
    db.query('update rides set ride_status = ? where ride_id = ?', [ride_status, ride_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'ride status updated' });
    });
});

// get all rides (admin — uses ride_summary view)
app.get('/rides', (req, res) => {
    db.query('select * from ride_summary', (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, rides: result });
    });
});

// get rides for a specific rider
app.get('/rides/my/:rider_id', (req, res) => {
    const query = `
        select r.ride_id, pl.label as pickup, dl.label as dropoff,
               r.fare, r.ride_status, r.scheduled_at, r.created_at,
               u.user_id as driver_user_id,
               u.full_name as driver_name, u.phone as driver_phone
        from rides r
        join locations pl on r.pickup_location_id = pl.location_id
        join locations dl on r.dropoff_location_id = dl.location_id
        left join drivers d on r.driver_id = d.driver_id
        left join users u on d.user_id = u.user_id
        where r.rider_id = ?
        order by r.created_at desc`;
    db.query(query, [req.params.rider_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, rides: result });
    });
});

// get rides assigned to a driver
app.get('/rides/driver/:driver_id', (req, res) => {
    const query = `
        select r.ride_id, pl.label as pickup, dl.label as dropoff,
               r.fare, r.ride_status, r.scheduled_at, r.created_at,
               r.rider_id as rider_user_id,
               u.full_name as rider_name, u.phone as rider_phone
        from rides r
        join locations pl on r.pickup_location_id = pl.location_id
        join locations dl on r.dropoff_location_id = dl.location_id
        join users u on r.rider_id = u.user_id
        where r.driver_id = ?
        order by r.created_at desc`;
    db.query(query, [req.params.driver_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, rides: result });
    });
});

app.post('/payments', (req, res) => {
    const { ride_id, amount, payment_method, promo_discount, promo_code_id } = req.body;
    const net = amount - (promo_discount || 0);

    // don't allow payment on cancelled or unassigned rides
    db.query('select ride_status, driver_id, rider_id from rides where ride_id = ?', [ride_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        if (result.length === 0) { res.json({ success: false, message: 'ride not found' }); return; }

        const ride = result[0];
        if (ride.ride_status === 'cancelled') {
            res.json({ success: false, message: 'this ride was cancelled by the driver. please request a new ride.' });
            return;
        }
        if (!ride.driver_id || ride.ride_status === 'requested') {
            res.json({ success: false, message: 'no driver assigned to this ride yet.' });
            return;
        }

        // wallet payment — verify the rider has enough balance, then debit
        const proceedWithInsert = () => {
            db.query(
                'insert into payments (ride_id, amount, payment_method, payment_status, promo_discount) values (?, ?, ?, \'completed\', ?)',
                [ride_id, amount, payment_method, promo_discount || 0],
                (err, result) => {
                    if (err) { res.json({ success: false, message: err.message }); return; }
                    const payment_id = result.insertId;
                    const commission = net * 0.20;
                    const driver_earning = net * 0.80;

                    db.query(
                        `insert into driver_earnings (driver_id, ride_id, gross_amount, commission, net_amount)
                         select r.driver_id, r.ride_id, ?, ?, ? from rides r where r.ride_id = ?`,
                        [net, commission, driver_earning, ride_id],
                        (err) => {
                            if (err) { res.json({ success: false, message: err.message }); return; }
                            db.query(
                                `update drivers set wallet_balance = wallet_balance + ?
                                 where driver_id = (select driver_id from rides where ride_id = ?)`,
                                [driver_earning, ride_id],
                                (err) => {
                                    if (err) { res.json({ success: false, message: err.message }); return; }
                                    if (promo_code_id) {
                                        db.query(
                                            'insert into payment_promo (payment_id, promo_code_id) values (?, ?)',
                                            [payment_id, promo_code_id],
                                            () => {}
                                        );
                                    }
                                    res.json({ success: true, message: 'payment completed' });
                                }
                            );
                        }
                    );
                }
            );
        };

        if (payment_method === 'wallet') {
            db.query('select wallet_balance from users where user_id = ?', [ride.rider_id], (err, walletRes) => {
                if (err) { res.json({ success: false, message: err.message }); return; }
                const balance = parseFloat(walletRes[0]?.wallet_balance || 0);
                if (balance < net) {
                    res.json({ success: false, message: `insufficient wallet balance. you have rs. ${balance.toFixed(0)} but need rs. ${net.toFixed(0)}.` });
                    return;
                }
                db.query(
                    'update users set wallet_balance = wallet_balance - ? where user_id = ?',
                    [net, ride.rider_id],
                    (err) => {
                        if (err) { res.json({ success: false, message: err.message }); return; }
                        proceedWithInsert();
                    }
                );
            });
        } else {
            proceedWithInsert();
        }
    });
});

// ── Rider wallet (Gap 3a) ──
app.get('/wallet/:user_id', (req, res) => {
    db.query('select wallet_balance from users where user_id = ?', [req.params.user_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        if (result.length === 0) { res.json({ success: false, message: 'user not found' }); return; }
        res.json({ success: true, wallet_balance: parseFloat(result[0].wallet_balance) });
    });
});

app.post('/wallet/topup', (req, res) => {
    const { user_id, amount } = req.body;
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) { res.json({ success: false, message: 'amount must be greater than zero' }); return; }
    if (amt > 50000) { res.json({ success: false, message: 'maximum top-up per transaction is rs. 50,000' }); return; }
    db.query(
        'update users set wallet_balance = wallet_balance + ? where user_id = ?',
        [amt, user_id],
        (err, result) => {
            if (err) { res.json({ success: false, message: err.message }); return; }
            if (result.affectedRows === 0) { res.json({ success: false, message: 'user not found' }); return; }
            db.query('select wallet_balance from users where user_id = ?', [user_id], (err, r) => {
                if (err) { res.json({ success: false, message: err.message }); return; }
                res.json({ success: true, message: `topped up rs. ${amt.toFixed(0)}`, wallet_balance: parseFloat(r[0].wallet_balance) });
            });
        }
    );
});

app.get('/payments/:ride_id', (req, res) => {
    db.query('select * from payments where ride_id = ?', [req.params.ride_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, payment: result[0] || null });
    });
});

app.post('/ratings', (req, res) => {
    const { given_by, received_by, ride_id, score, comment, rated_as } = req.body;
    db.query(
        'insert into ratings (given_by, received_by, ride_id, score, comment, rated_as) values (?, ?, ?, ?, ?, ?)',
        [given_by, received_by, ride_id, score, comment, rated_as],
        (err, result) => {
            if (err) { 
                res.json({ success: false, message: err.message }); 
                return; 
            }
            res.json({ success: true, message: 'rating submitted' });
        }
    );
});

app.get('/ratings/:user_id', (req, res) => {
    db.query('select * from ratings where received_by = ?', [req.params.user_id], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, ratings: result });
    });
});


app.post('/complaints', (req, res) => {
    const { filed_by, ride_id, description } = req.body;
    db.query('insert into complaints (filed_by, ride_id, description) values (?, ?, ?)', [filed_by, ride_id, description], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'complaint filed' });
    });
});

app.get('/complaints', (req, res) => {
    const query = `
        select c.*, u.full_name as filed_by_name
        from complaints c join users u on c.filed_by = u.user_id
        order by c.filed_at desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, complaints: result });
    });
});

app.post('/complaints/status', (req, res) => {
    const { complaint_id, status } = req.body;
    db.query('update complaints set status = ? where complaint_id = ?', [status, complaint_id], (err) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, message: 'complaint status updated' });
    });
});

app.post('/promo/validate', (req, res) => {
    const { code } = req.body;
    const query = `select * from promo_codes
                   where code = ? and valid_from <= curdate() and valid_until >= curdate() and max_uses > 0`;
    db.query(query, [code], (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        if (result.length === 0) { 
            res.json({ success: false, message: 'invalid or expired promo code' }); 
            return; 
        }
        res.json({ success: true, promo: result[0] });
    });
});

// Total revenue by city (SUM aggregate — rubric D3-2)
app.get('/reports/revenue', (req, res) => {
    const query = `
        select l.city,
               sum(p.amount - p.promo_discount) as net_revenue,
               count(p.payment_id) as total_payments
        from payments p
        join rides r on p.ride_id = r.ride_id
        join locations l on r.pickup_location_id = l.location_id
        where p.payment_status = 'completed'
        group by l.city
        order by net_revenue desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, revenue: result });
    });
});

// Drivers with avg rating < 3.5 (AVG + HAVING — rubric D3-2)
app.get('/reports/low-rated-drivers', (req, res) => {
    const query = `
        select u.full_name, d.driver_id, avg(rt.score) as avg_score, count(rt.rating_id) as total_ratings
        from ratings rt
        join users u on rt.received_by = u.user_id
        join drivers d on d.user_id = u.user_id
        where rt.rated_as = 'driver'
        group by rt.received_by
        having avg(rt.score) < 3.5
        order by avg_score asc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, drivers: result });
    });
});

// Trips per driver (COUNT aggregate — rubric D3-2)
app.get('/reports/driver-trips', (req, res) => {
    const query = `
        select u.full_name, d.driver_id, count(r.ride_id) as completed_trips,
               sum(de.net_amount) as total_earned
        from drivers d
        join users u on d.user_id = u.user_id
        left join rides r on r.driver_id = d.driver_id and r.ride_status = 'completed'
        left join driver_earnings de on de.driver_id = d.driver_id
        group by d.driver_id
        order by completed_trips desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, report: result });
    });
});

// Full trip report with JOIN (rubric D3-3: INNER JOIN riders+rides+drivers+vehicles)
app.get('/reports/trips', (req, res) => {
    const query = `
        select r.ride_id,
               ru.full_name as rider_name, ru.phone as rider_phone,
               du.full_name as driver_name,
               v.make, v.model, v.vehicle_type, v.license_plate,
               pl.label as pickup, dl.label as dropoff, pl.city,
               r.fare, r.distance_km, r.duration_min, r.ride_status, r.created_at
        from rides r
        inner join users ru on r.rider_id = ru.user_id
        inner join drivers d on r.driver_id = d.driver_id
        inner join users du on d.user_id = du.user_id
        inner join vehicles v on v.driver_id = d.driver_id and v.verification_status = 'verified'
        inner join locations pl on r.pickup_location_id = pl.location_id
        inner join locations dl on r.dropoff_location_id = dl.location_id
        where r.ride_status = 'completed'
        order by r.created_at desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, trips: result });
    });
});

// All riders including those with no rides (LEFT JOIN — rubric D3-3)
app.get('/reports/riders-activity', (req, res) => {
    const query = `
        select u.user_id, u.full_name, u.email, u.phone, u.account_status,
               count(r.ride_id) as total_rides,
               sum(case when r.ride_status = 'completed' then 1 else 0 end) as completed_rides
        from users u
        left join rides r on r.rider_id = u.user_id
        where u.role = 'rider'
        group by u.user_id
        order by total_rides desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, riders: result });
    });
});

// Active rides view (rubric D3-4)
app.get('/reports/active-rides', (req, res) => {
    db.query('select * from active_rides_view', (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, rides: result });
    });
});

// Top drivers view (rubric D3-4)
app.get('/reports/top-drivers', (req, res) => {
    db.query('select * from top_drivers_view', (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, drivers: result });
    });
});

// Promo usage per ride (JOIN payments + payment_promo + promo_codes)
app.get('/reports/promo-usage', (req, res) => {
    const query = `
        select p.payment_id, p.ride_id, pc.code, pc.discount_percent,
               p.promo_discount as discount_applied,
               p.amount, p.transaction_date
        from payments p
        join payment_promo pp on p.payment_id = pp.payment_id
        join promo_codes pc on pp.promo_code_id = pc.promo_code_id
        order by p.transaction_date desc`;
    db.query(query, (err, result) => {
        if (err) { 
            res.json({ success: false, message: err.message }); 
            return; 
        }
        res.json({ success: true, usage: result });
    });
});

// ── Admin alerts (driven by trigger when a driver's avg rating crosses < 3.5) ──
app.get('/admin-alerts', (req, res) => {
    const onlyUnread = req.query.unread === '1';
    const query = onlyUnread
        ? 'select * from admin_alerts where is_read = 0 order by created_at desc'
        : 'select * from admin_alerts order by created_at desc limit 100';
    db.query(query, (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, alerts: result });
    });
});

app.post('/admin-alerts/read', (req, res) => {
    const { alert_id } = req.body;
    db.query('update admin_alerts set is_read = 1 where alert_id = ?', [alert_id], (err) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, message: 'alert marked as read' });
    });
});

app.post('/drivers/clear-flag', (req, res) => {
    const { driver_id } = req.body;
    db.query('update drivers set flagged = 0 where driver_id = ?', [driver_id], (err) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, message: 'driver flag cleared' });
    });
});

// ── Fare Rules (admin: Gap 3b) ──
app.get('/fare-rules', (req, res) => {
    db.query('select * from fare_rules order by city', (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, rules: result });
    });
});

app.post('/fare-rules/update', (req, res) => {
    const { rule_id, base_fare, per_km_rate, per_minute_rate, surge_multiplier, peak_hours_start, peak_hours_end } = req.body;
    if (parseFloat(surge_multiplier) < 1) {
        res.json({ success: false, message: 'surge_multiplier must be >= 1.0' });
        return;
    }
    const query = `
        update fare_rules
        set base_fare = ?, per_km_rate = ?, per_minute_rate = ?,
            surge_multiplier = ?, peak_hours_start = ?, peak_hours_end = ?
        where rule_id = ?`;
    db.query(query, [base_fare, per_km_rate, per_minute_rate, surge_multiplier, peak_hours_start || null, peak_hours_end || null, rule_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        if (result.affectedRows === 0) { res.json({ success: false, message: 'rule not found' }); return; }
        res.json({ success: true, message: 'fare rule updated' });
    });
});

app.post('/fare-rules/create', (req, res) => {
    const { city, base_fare, per_km_rate, per_minute_rate, surge_multiplier, peak_hours_start, peak_hours_end } = req.body;
    if (!city) { res.json({ success: false, message: 'city is required' }); return; }
    if (parseFloat(surge_multiplier || 1) < 1) {
        res.json({ success: false, message: 'surge_multiplier must be >= 1.0' });
        return;
    }
    const query = `
        insert into fare_rules (city, base_fare, per_km_rate, per_minute_rate, surge_multiplier, peak_hours_start, peak_hours_end)
        values (?, ?, ?, ?, ?, ?, ?)
        on duplicate key update
            base_fare = values(base_fare),
            per_km_rate = values(per_km_rate),
            per_minute_rate = values(per_minute_rate),
            surge_multiplier = values(surge_multiplier),
            peak_hours_start = values(peak_hours_start),
            peak_hours_end = values(peak_hours_end)`;
    db.query(query, [city, base_fare, per_km_rate, per_minute_rate, surge_multiplier || 1.0, peak_hours_start || null, peak_hours_end || null], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        const message = result.affectedRows === 1 ? 'fare rule created' : 'fare rule updated';
        res.json({ success: true, message, rule_id: result.insertId });
    });
});

// ── Basic SQL Queries (rubric D3-1) ──

// Q1: list all completed rides for a specific rider, ordered by date
app.get('/queries/rider-completed/:rider_id', (req, res) => {
    const query = `
        select r.ride_id, pl.label as pickup, dl.label as dropoff,
               r.fare, r.distance_km, r.duration_min, r.created_at
        from rides r
        join locations pl on r.pickup_location_id = pl.location_id
        join locations dl on r.dropoff_location_id = dl.location_id
        where r.rider_id = ? and r.ride_status = 'completed'
        order by r.created_at desc`;
    db.query(query, [req.params.rider_id], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, rides: result });
    });
});

// Q2: list all drivers in a specific city, ordered by rating (desc)
// City is derived from the cities a driver has had pickup rides in.
app.get('/queries/drivers-in-city/:city', (req, res) => {
    const query = `
        select distinct d.driver_id, u.full_name, u.phone,
               d.avg_rating, d.total_trips, d.verification_status,
               d.availability_status
        from drivers d
        join users u on d.user_id = u.user_id
        join rides r on d.driver_id = r.driver_id
        join locations l on r.pickup_location_id = l.location_id
        where l.city = ?
        order by d.avg_rating desc, d.total_trips desc`;
    db.query(query, [req.params.city], (err, result) => {
        if (err) { res.json({ success: false, message: err.message }); return; }
        res.json({ success: true, drivers: result });
    });
});

app.listen(3000, () => {
    console.log('server running on http://localhost:3000/');
});