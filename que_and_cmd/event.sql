use ride_system;
 
drop event if exists expire_promo_codes;
create event expire_promo_codes
    on schedule every 1 day
    starts (date(now()) + interval 1 day)   # starts next midnight
    do
        update promo_codes set max_uses = 0 where valid_until < curdate();
