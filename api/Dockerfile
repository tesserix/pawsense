FROM rust:1-trixie AS build
WORKDIR /build
COPY Cargo.toml .
COPY src src
RUN cargo build --release && curl --fail --silent --show-error https://truststore.pki.rds.amazonaws.com/ap-south-1/ap-south-1-bundle.pem -o /rds.pem && openssl x509 -in /rds.pem -noout

FROM python:3.13-slim-trixie
RUN pip install --no-cache-dir hvac==2.4.0 boto3==1.42.50
COPY --from=build /build/target/release/pawsense /usr/local/bin/pawsense
COPY --from=build /rds.pem /etc/rds.pem
COPY startup.py /startup.py
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["python", "-B", "/startup.py"]
