use ride_system;

# view 1: top rated drivers leaderboard by city
drop view if exists top_rated_drivers;
create view top_rated_drivers as
select 
    u.full_name,
    u.phone,
    l.city,
    d.avg_rating,
    d.total_trips
from drivers d
join users u on d.user_id = u.user_id join rides r on d.driver_id = r.driver_id 
join locations l on r.pickup_location_id = l.location_id
where d.verification_status = 'verified'
group by d.driver_id, l.city
order by d.avg_rating desc;

# view 2: ride summary for easy display
drop view if exists ride_summary;
create view ride_summary as
select
    r.ride_id,
    u.full_name as rider_name,
    d.full_name as driver_name,
    pl.label as pickup,
    dl.label as dropoff,
    r.fare,
    r.ride_status,
    r.created_at
from rides r
join users u on r.rider_id = u.user_id left join drivers dr on r.driver_id = dr.driver_id
left join users d on dr.user_id = d.user_id join locations pl on r.pickup_location_id = pl.location_id
join locations dl on r.dropoff_location_id = dl.location_id;

# view 3: ActiveRidesView
drop view if exists active_rides_view;
create view active_rides_view as
select
    r.ride_id,
    u.full_name  as rider_name,
    u.phone      as rider_phone,
    du.full_name as driver_name,
    du.phone     as driver_phone,
    pl.label     as pickup,
    pl.city      as city,
    dl.label     as dropoff,
    r.ride_status,
    r.fare,
    r.created_at
from rides r
join users u    on r.rider_id   = u.user_id
join locations pl on r.pickup_location_id  = pl.location_id
join locations dl on r.dropoff_location_id = dl.location_id
left join drivers d  on r.driver_id = d.driver_id
left join users   du on d.user_id   = du.user_id
where r.ride_status in ('requested','assigned','ongoing');
 
# view 4: TopDriversView: drivers with avg_rating > 4.5
drop view if exists top_drivers_view;
create view top_drivers_view as
select
    d.driver_id,
    u.full_name,
    u.phone,
    d.avg_rating,
    d.total_trips,
    d.verification_status
from drivers d
join users u on d.user_id = u.user_id
where d.avg_rating > 4.5
  and d.verification_status = 'verified'
order by d.avg_rating desc;
 

