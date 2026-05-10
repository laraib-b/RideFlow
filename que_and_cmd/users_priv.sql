use ride_system;

drop user if exists 'rider_user'@'%';
create user 'rider_user'@'%' identified by 'rider2544';
grant select, insert on ride_system.users to 'rider_user'@'%';
grant select, insert on ride_system.rides to 'rider_user'@'%';
grant select, insert on ride_system.payments to 'rider_user'@'%';
grant select, insert on ride_system.ratings to 'rider_user'@'%';
grant select, insert on ride_system.complaints to 'rider_user'@'%';
grant select on ride_system.locations to 'rider_user'@'%';
grant select on ride_system.promo_codes to 'rider_user'@'%';

drop user if exists 'driver_user'@'%';
create user 'driver_user'@'%' identified by 'driver2544';
grant select, update on ride_system.rides to 'driver_user'@'%';
grant select, insert on ride_system.ratings to 'driver_user'@'%';
grant select on ride_system.driver_earnings to 'driver_user'@'%';
grant select, update on ride_system.drivers to 'driver_user'@'%';
grant select on ride_system.locations to 'driver_user'@'%';

drop user if exists 'admin_user'@'%';
create user 'admin_user'@'%' identified by 'admin2616';
grant all privileges on ride_system.* to 'admin_user'@'%';

drop user if exists 'support_user'@'%';
create user 'support_user'@'%' identified by 'support2544';
grant select, insert on ride_system.complaints to 'support_user'@'%';
grant select on ride_system.rides to 'support_user'@'%';
grant select on ride_system.users to 'support_user'@'%';
revoke delete on ride_system.complaints from 'support_user'@'%';
