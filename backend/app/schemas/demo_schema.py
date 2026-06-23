from pydantic import BaseModel


class DemoSeedRequest(BaseModel):
    include_reports: bool = False


class DemoSeedResponse(BaseModel):
    created: bool
    users: int
    surveys: int
    defects: int
    repair_tasks: int
    reports: int


class SampleVideoDemoResponse(BaseModel):
    survey_run_id: str
    status: str
    message: str
