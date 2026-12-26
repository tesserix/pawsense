FROM rust:1-trixie AS build
WORKDIR /build
COPY Cargo.toml .
COPY src src
COPY references/library.json /tmp/library.json
RUN sha256sum /tmp/library.json | cut -d' ' -f1 > /tmp/library.sha256
COPY --from=locations data.json /mobile/locations/data.json
RUN cargo build --release && curl --fail --silent --show-error https://truststore.pki.rds.amazonaws.com/ap-south-1/ap-south-1-bundle.pem -o /rds.pem && openssl x509 -in /rds.pem -noout

FROM python:3.13-slim-trixie
RUN pip install --no-cache-dir requests "psycopg[binary]>=3.2,<4" boto3==1.42.50
COPY --from=build /build/target/release/pawsense /usr/local/bin/pawsense
COPY --from=build /rds.pem /etc/rds.pem
RUN pip install --no-cache-dir "https://github.com/tesserix/agent-development-kit/releases/download/v0.54.2/tesserix_adk-0.54.2-py3-none-any.whl#sha256=d28d4762cc55334b0aaf2b230adc8c14b5a77d12c14898fb6aa0aebf15f3cd11"
COPY observation_agent.py /observation_agent.py
COPY --from=build /tmp/library.sha256 /library.sha256
COPY reference_library.py /reference_library.py
COPY vet_agent.py clinical_signs.py pawsense-vet-v2.json migrations/004_care.sql /
COPY pawsense-v2.json migrations/003_birds.sql /
COPY startup.py /startup.py
COPY migrations/005_paid_usage.sql /
COPY migrate.py migrations/001_pets.sql migrations/002_usernames.sql /
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["python", "-B", "/startup.py"]
