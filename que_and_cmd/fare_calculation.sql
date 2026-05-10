use ride_system;

drop procedure if exists calculate_fare;

delimiter $$

create procedure calculate_fare(in p_ride_id int)
begin
    declare v_base_fare decimal(10,2);
    declare v_per_km decimal(10,2);
    declare v_per_min decimal(10,2);
    declare v_surge decimal(4,2);
    declare v_city varchar(100);
    declare v_final_fare decimal(10,2);
    declare v_distance_km decimal(6,2);
    declare v_duration_min int;
    declare v_current_hour int;
    declare v_pickup_id int;
    declare v_dropoff_id int;

    set v_current_hour = hour(now());

    -- get pickup, dropoff, city
    select r.pickup_location_id, r.dropoff_location_id, l.city
    into v_pickup_id, v_dropoff_id, v_city
    from rides r
    join locations l on r.pickup_location_id = l.location_id
    where r.ride_id = p_ride_id;

    -- get distance and duration from lookup table
    select distance_km, duration_min
    into v_distance_km, v_duration_min
    from location_distances
    where from_id = v_pickup_id and to_id = v_dropoff_id;

    -- get fare rules for city
    select base_fare, per_km_rate, per_minute_rate, surge_multiplier
    into v_base_fare, v_per_km, v_per_min, v_surge
    from fare_rules
    where city = v_city
    limit 1;

    -- apply surge during peak hours (8-10am or 5-8pm)
    if v_current_hour between 8 and 10 or v_current_hour between 17 and 20 then
        set v_final_fare = (v_base_fare + (v_per_km * v_distance_km) + (v_per_min * v_duration_min)) * v_surge;
    else
        set v_final_fare = v_base_fare + (v_per_km * v_distance_km) + (v_per_min * v_duration_min);
    end if;

    -- store everything on the ride row
    update rides
    set fare = v_final_fare,
        distance_km = v_distance_km,
        duration_min = v_duration_min
    where ride_id = p_ride_id;

    select v_final_fare as calculated_fare, v_distance_km as distance_km, v_duration_min as duration_min;
end $$

delimiter ;