drop database if exists ride_system;
create database ride_system;
use ride_system;

create table users (
    user_id int auto_increment primary key,
    full_name varchar(100) not null,
    email varchar(150) not null unique,
    phone varchar(20) not null unique,
    password varchar(255) not null,
    registered_at timestamp default current_timestamp,
    role varchar(20) not null check (role in ('rider','driver','admin')),
    account_status varchar(20) default 'active' check (account_status in ('active','suspended','deleted')),
    wallet_balance decimal(10,2) default 0.00 check (wallet_balance >= 0)
);

create table drivers (
    driver_id int auto_increment primary key,
    user_id int not null unique,
    license_number varchar(50) not null unique,
    cnic varchar(20) not null unique,
    verification_status varchar(20) default 'pending' check (verification_status in ('pending','verified','rejected')),
    availability_status varchar(20) default 'offline' check (availability_status in ('available','busy','offline')),
    avg_rating decimal(2,1) default 0.0 check (avg_rating between 0 and 5),
    total_trips int default 0 check (total_trips >= 0),
    wallet_balance decimal(10,2) default 0.00 check (wallet_balance >= 0),
    flagged tinyint(1) default 0,
    foreign key (user_id) references users(user_id) on delete cascade
);

create table vehicles (
    vehicle_id int auto_increment primary key,
    driver_id int not null,
    license_plate varchar(20) not null unique,
    vehicle_type varchar(50) not null check (vehicle_type in ('economy','premium','bike')),
    make varchar(50) not null,
    model varchar(50) not null,
    year year not null,
    color varchar(30),
    verification_status varchar(20) default 'pending' check (verification_status in ('pending','verified','rejected')),
    foreign key (driver_id) references drivers(driver_id) on delete cascade
);

create table locations (
    location_id int auto_increment primary key,
    label varchar(100),
    city varchar(100) not null,
    latitude decimal(10,7) not null,
    longitude decimal(10,7) not null
);

create table fare_rules (
    rule_id int auto_increment primary key,
    city varchar(100) not null unique,
    base_fare decimal(10,2) not null check (base_fare >= 0),
    per_km_rate decimal(10,2) not null check (per_km_rate >= 0),
    per_minute_rate decimal(10,2) not null check (per_minute_rate >= 0),
    surge_multiplier decimal(4,2) default 1.00 check (surge_multiplier >= 1),
    peak_hours_start time,
    peak_hours_end time
);

create table rides (
    ride_id int auto_increment primary key,
    rider_id int not null,
    driver_id int,
    vehicle_id int,
    pickup_location_id int not null,
    dropoff_location_id int not null,
    scheduled_at timestamp,
    fare decimal(10,2) check (fare >= 0),
    distance_km decimal(6,2),
    duration_min int,
    ride_status varchar(20) default 'requested' check (ride_status in ('requested','assigned','ongoing','completed','cancelled')),
    created_at timestamp default current_timestamp,
    foreign key (rider_id) references users(user_id),
    foreign key (driver_id) references drivers(driver_id),
    foreign key (vehicle_id) references vehicles(vehicle_id),
    foreign key (pickup_location_id) references locations(location_id),
    foreign key (dropoff_location_id) references locations(location_id)
);

create table payments (
    payment_id int auto_increment primary key,
    ride_id int not null unique,
    amount decimal(10,2) not null check (amount >= 0),
    payment_method varchar(20) not null check (payment_method in ('cash','card','wallet')),
    payment_status varchar(20) default 'pending' check (payment_status in ('pending','completed','failed','refunded')),
    transaction_date timestamp default current_timestamp,
    promo_discount decimal(10,2) default 0 check (promo_discount >= 0),
    foreign key (ride_id) references rides(ride_id) on delete cascade
);

create table promo_codes (
    promo_code_id int auto_increment primary key,
    code varchar(50) not null unique,
    discount_percent decimal(5,2) not null check (discount_percent between 0 and 100),
    max_uses int default 1 check (max_uses >= 1),
    valid_from date not null,
    valid_until date not null,
    check (valid_until >= valid_from)
);

create table payment_promo (
    payment_id int primary key,
    promo_code_id int not null,
    foreign key (payment_id) references payments(payment_id) on delete cascade,
    foreign key (promo_code_id) references promo_codes(promo_code_id)
);

create table ratings (
    rating_id int auto_increment primary key,
    given_by int not null,
    received_by int not null,
    ride_id int not null,
    score int not null check (score between 1 and 5),
    comment text,
    rated_as varchar(10) not null check (rated_as in ('driver','rider')),
    created_at timestamp default current_timestamp,
    foreign key (given_by) references users(user_id),
    foreign key (received_by) references users(user_id),
    foreign key (ride_id) references rides(ride_id)
);

create table complaints (
    complaint_id int auto_increment primary key,
    filed_by int not null,
    ride_id int not null,
    description text not null,
    status varchar(20) default 'open' check (status in ('open','in_progress','resolved','closed')),
    filed_at timestamp default current_timestamp,
    foreign key (filed_by) references users(user_id),
    foreign key (ride_id) references rides(ride_id)
);

create table driver_earnings (
    earning_id int auto_increment primary key,
    driver_id int not null,
    ride_id int not null unique,
    gross_amount decimal(10,2) not null,
    commission decimal(10,2) not null,
    net_amount decimal(10,2) not null,
    earned_at timestamp default current_timestamp,
    foreign key (driver_id) references drivers(driver_id),
    foreign key (ride_id) references rides(ride_id)
);

create table if not exists location_distances (
    from_id int not null,
    to_id int not null,
    distance_km decimal(6,2) not null,
    duration_min int not null,
    primary key (from_id, to_id),
    foreign key (from_id) references locations(location_id),
    foreign key (to_id) references locations(location_id)
);

create table admin_alerts (
    alert_id int auto_increment primary key,
    alert_type varchar(40) not null,
    target_id int,
    message varchar(255) not null,
    is_read tinyint(1) default 0,
    created_at timestamp default current_timestamp
);

create index idx_rider_id on rides(rider_id);
create index idx_driver_id on rides(driver_id);
create index idx_ride_status on rides(ride_status);
create index idx_city on locations(city);
create index idx_alerts_unread on admin_alerts(is_read, created_at);
