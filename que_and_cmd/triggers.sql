use ride_system;

delimiter $$

# trigger 1: recalculate avg_rating after every new rating, and
# flag + notify admin if a driver's average drops below 3.5
# (requires >= 3 ratings so brand-new drivers aren't punished for one bad review)
drop trigger if exists after_rating_insert $$
create trigger after_rating_insert after insert on ratings for each row
begin
    declare v_avg decimal(2,1);
    declare v_total int;
    declare v_driver_id int;
    declare v_was_flagged tinyint(1);

    if new.rated_as = 'driver' then
        select avg(score), count(*)
        into v_avg, v_total
        from ratings where received_by = new.received_by and rated_as = 'driver';

        update drivers set avg_rating = v_avg where user_id = new.received_by;

        select driver_id, flagged
        into v_driver_id, v_was_flagged
        from drivers where user_id = new.received_by;

        if v_avg < 3.5 and v_total >= 3 and v_was_flagged = 0 then
            update drivers set flagged = 1 where driver_id = v_driver_id;

            insert into admin_alerts (alert_type, target_id, message)
            values ('low_rated_driver', v_driver_id,
                    concat('Driver #', v_driver_id, ' avg rating dropped to ', v_avg,
                           ' over ', v_total, ' ratings.'));
        end if;
    end if;
end $$

# trigger 2: (kept slot, intentionally inert — flagging logic moved into trigger 1)
drop trigger if exists flag_low_rated_driver $$

# trigger 3: update total_trips when ride is completed
drop trigger if exists after_ride_completed $$
create trigger after_ride_completed after update on rides for each row
begin
    if new.ride_status = 'completed' and old.ride_status != 'completed' then
        update drivers set total_trips = total_trips + 1 where driver_id = new.driver_id;
    end if;
end $$

# Trigger 4	: mark ride completed when payment is inserted as completed
drop trigger if exists after_payment_completed $$
create trigger after_payment_completed after insert on payments for each row
begin
    if new.payment_status = 'completed' then
        update rides set ride_status = 'completed' where ride_id = new.ride_id;
    end if;
end $$

# Trigger 5: increment promo code usage when applied
drop trigger if exists after_promo_applied $$
create trigger after_promo_applied after insert on payment_promo for each row
begin
    # We track usage count via a simple counter; add used_count column if needed
    # For now: nothing to increment unless you add a used_count column.
    # Add used_count to promo_codes if not present:
    # ALTER TABLE promo_codes ADD COLUMN used_count INT DEFAULT 0;
    update promo_codes set max_uses = max_uses - 1 where promo_code_id = new.promo_code_id;
end $$

# Trigger 6: free driver back to available when ride is completed/cancelled
drop trigger if exists after_ride_status_change $$
create trigger after_ride_status_change after update on rides for each row
begin
    if (new.ride_status = 'completed' or new.ride_status = 'cancelled') and old.ride_status not in ('completed', 'cancelled')
       and new.driver_id is not null then
		update drivers set availability_status = 'available' where driver_id = new.driver_id;
    end if;
end $$
 
delimiter ;